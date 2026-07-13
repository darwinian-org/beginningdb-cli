import { Command, Option } from 'clipanion';
import { readQueue, markProcessed } from '../services/queue.js';
import { extractVideoId } from '../utils/youtube.js';
import { readConfig, resolveApiKey } from '../services/config.js';
import { SupadataClient, withRetry } from '../services/supadata.js';
import { formatTranscriptMarkdown, formatTranscriptPlainText } from '../services/transcript.js';
import { indexTranscriptBulk } from '../services/index.js';
import { generateSlug } from '../utils/slug.js';
import { normalizeYouTubeUrl } from '../utils/youtube.js';
import { getTranscriptsDir } from '../utils/paths.js';
import { findExistingTranscript } from './UrlCommand.js';
import { BgngError, type TranscriptMeta } from '../types.js';
import { green, yellow, red, bold, dim, cyan } from '../utils/formatting.js';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const INTER_REQUEST_DELAY_MS = 2000;

export class UrlBatchCommand extends Command {
  static paths = [['url', 'batch-process']];

  static usage = Command.Usage({
    description: 'Process all pending URLs in the queue',
    details: `
      Reads queue.md, fetches each pending URL, saves transcripts, and moves
      processed entries to the Processed section. Progress is written after
      each URL so a crash won't lose completed work.
    `,
    examples: [
      ['Process all pending', 'bgng url batch-process'],
      ['Dry run (no fetching)', 'bgng url batch-process --dry-run'],
      ['Bulk index at end', 'bgng url batch-process --no-index'],
    ],
  });

  dryRun = Option.Boolean('--dry-run', false, {
    description: 'Show what would be processed without fetching',
  });

  noIndex = Option.Boolean('--no-index', false, {
    description: 'Skip per-URL indexing; run one bulk index pass at the end',
  });

  continueOnError = Option.Boolean('--continue-on-error', true, {
    description: 'Continue to the next URL if one fails (default: true)',
  });

  async execute(): Promise<number> {
    try {
      await this.run();
      return 0;
    } catch (err) {
      if (err instanceof BgngError) {
        this.context.stderr.write(`${red('error:')} ${err.message}\n`);
        return err.exitCode;
      }
      this.context.stderr.write(`${red('error:')} ${String(err)}\n`);
      return 1;
    }
  }

  private async run(): Promise<void> {
    const state = readQueue();

    if (state.pending.length === 0) {
      this.context.stdout.write(`${yellow('!')} Queue is empty. Add URLs with ${cyan('bgng queue add <URL>')}\n`);
      return;
    }

    this.context.stdout.write(`${bold(`Processing ${state.pending.length} pending URL(s)`)}\n\n`);

    if (this.dryRun) {
      for (const url of state.pending) {
        this.context.stdout.write(`  ${cyan('·')} ${url}\n`);
      }
      this.context.stdout.write(`\n${dim('(dry run — nothing fetched)')}\n`);
      return;
    }

    const config = readConfig();
    const apiKey = resolveApiKey(config);
    const client = new SupadataClient(apiKey);
    const transcriptsDir = getTranscriptsDir();

    let processed = 0;
    let failed = 0;
    let skipped = 0;
    const indexedFolders: Array<{ title: string; channel: string; url: string; dateFolder: string; slug: string }> = [];

    for (let i = 0; i < state.pending.length; i++) {
      const url = state.pending[i]!;
      const n = `[${i + 1}/${state.pending.length}]`;

      this.context.stdout.write(`${n} ${url}\n`);

      // Check for duplicates
      const videoId = extractVideoId(url);
      if (!videoId) {
        this.context.stdout.write(`  ${yellow('!')} Invalid YouTube URL — skipping\n`);
        skipped++;
        continue;
      }

      const existing = findExistingTranscript(transcriptsDir, videoId);
      if (existing) {
        this.context.stdout.write(`  ${yellow('!')} Already in library — skipping\n`);
        skipped++;
        continue;
      }

      try {
        const canonicalUrl = normalizeYouTubeUrl(videoId);

        const meta = await withRetry(() => client.getVideoMetadata(canonicalUrl));
        this.context.stdout.write(`  ${dim(meta.title)}\n`);

        const transcriptResponse = await withRetry(() =>
          client.getTranscript({
            url: canonicalUrl,
            lang: config.transcriptLang,
            mode: config.transcriptMode,
          })
        );

        const slug = generateSlug(meta.title, videoId);
        const dateFolder = new Date().toISOString().split('T')[0]!;
        const videoFolder = path.join(transcriptsDir, dateFolder, slug);
        mkdirSync(videoFolder, { recursive: true });

        writeFileSync(
          path.join(videoFolder, 'transcript.md'),
          formatTranscriptMarkdown(transcriptResponse.content, meta, canonicalUrl),
          'utf-8'
        );
        writeFileSync(
          path.join(videoFolder, 'transcript.txt'),
          formatTranscriptPlainText(transcriptResponse.content),
          'utf-8'
        );

        const transcriptMeta: TranscriptMeta = {
          videoId,
          url: canonicalUrl,
          title: meta.title,
          channel: meta.channelName,
          duration: meta.duration,
          lang: transcriptResponse.lang,
          availableLangs: transcriptResponse.availableLangs,
          processedAt: new Date().toISOString(),
          transcriptChunks: transcriptResponse.content.length,
          slug,
          folderPath: path.join(dateFolder, slug),
        };
        writeFileSync(
          path.join(videoFolder, 'meta.json'),
          JSON.stringify(transcriptMeta, null, 2) + '\n',
          'utf-8'
        );

        // Per-URL indexing (unless --no-index)
        if (!this.noIndex) {
          try {
            const { indexTranscript } = await import('../services/index.js');
            await indexTranscript(meta.title, meta.channelName, canonicalUrl, dateFolder, slug);
          } catch {
            // Non-fatal
          }
        } else {
          indexedFolders.push({ title: meta.title, channel: meta.channelName, url: canonicalUrl, dateFolder, slug });
        }

        // Mark processed (crash-safe — written after each URL)
        markProcessed(url, meta.title);
        processed++;

        this.context.stdout.write(`  ${green('✓')} Saved (${transcriptResponse.content.length} chunks)\n`);

        // Rate limit delay between requests
        if (i < state.pending.length - 1) {
          await sleep(INTER_REQUEST_DELAY_MS);
        }
      } catch (err) {
        failed++;
        const msg = err instanceof Error ? err.message : String(err);
        this.context.stdout.write(`  ${red('✗')} Failed: ${msg}\n`);
        if (!this.continueOnError) throw err;
      }

      this.context.stdout.write('\n');
    }

    // Bulk index pass (if --no-index was used per-URL)
    if (this.noIndex && indexedFolders.length > 0) {
      this.context.stdout.write('Running bulk index pass… ');
      try {
        await indexTranscriptBulk();
        this.context.stdout.write(`${green('✓')}\n\n`);
      } catch (err) {
        this.context.stdout.write(`${yellow('!')} Bulk index failed: ${String(err)}\n\n`);
      }
    }

    // Summary
    this.context.stdout.write(
      `${bold('Summary:')} ${green(`${processed} processed`)}, ` +
      (failed > 0 ? `${red(`${failed} failed`)}, ` : '') +
      `${skipped > 0 ? `${yellow(`${skipped} skipped`)}` : '0 skipped'}\n`
    );
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}
