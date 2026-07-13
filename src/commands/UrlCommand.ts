import { Command, Option } from 'clipanion';
import { mkdirSync, writeFileSync, existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { extractVideoId, normalizeYouTubeUrl } from '../utils/youtube.js';
import { generateSlug } from '../utils/slug.js';
import { readConfig, resolveApiKey } from '../services/config.js';
import { SupadataClient, withRetry } from '../services/supadata.js';
import { formatTranscriptMarkdown, formatTranscriptPlainText } from '../services/transcript.js';
import { resolveConfiguredKbBackend } from '../services/kb/resolve.js';
import { getTranscriptsDir, resolveOutputDir } from '../utils/paths.js';
import { BgngError, type TranscriptMeta } from '../types.js';
import { green, yellow, red, bold, cyan, dim } from '../utils/formatting.js';

export class UrlCommand extends Command {
  static paths = [['url']];

  static usage = Command.Usage({
    description: 'Fetch and index a YouTube transcript',
    details: `
      Downloads the transcript for a YouTube video, saves it as structured
      Markdown and plain text, then indexes it in the local search index.

      Supports all common YouTube URL formats plus bare video IDs.
    `,
    examples: [
      ['Fetch a video', 'bgng url https://www.youtube.com/watch?v=dQw4w9WgXcQ'],
      ['Short URL', 'bgng url https://youtu.be/dQw4w9WgXcQ'],
      ['Skip indexing', 'bgng url <URL> --no-index'],
      ['Force re-fetch', 'bgng url <URL> --force'],
      ['Save flat into an exact directory', 'bgng url <URL> --output-dir ./my-transcripts'],
      ['Save under a parent directory (date/slug nesting)', 'bgng url <URL> --into ./my-transcripts'],
    ],
  });

  url = Option.String({ required: true });

  lang = Option.String('--lang', {
    description: 'Preferred transcript language (ISO 639-1 code)',
  });

  mode = Option.String('--mode', {
    description: 'Transcript mode: native | auto | generate',
  }) as 'native' | 'auto' | 'generate' | undefined;

  noIndex = Option.Boolean('--no-index', false, {
    description: 'Skip qmd indexing (index later with batch-process)',
  });

  force = Option.Boolean('--force', false, {
    description: 'Re-fetch even if this video is already in the library',
  });

  outputDir = Option.String('--output-dir', {
    description: 'Write files flat into this exact directory (no date/slug nesting)',
  });

  into = Option.String('--into', {
    description: 'Parent directory; the date/slug subfolder is created under it',
  });

  mirrorByChannel = Option.Boolean('--mirror-by-channel', false, {
    description: 'Also place the transcript under /by-channel/<channel>/ (remote backend only)',
  });

  backend = Option.String('--backend', {
    description: 'KB backend override: qmd (local) or beginningdb (remote)',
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

  async run(): Promise<{ slug: string; folderPath: string }> {
    // ── Validate mutually-exclusive flags ──────────────────────────────────
    if (this.outputDir && this.into) {
      throw new BgngError('--output-dir and --into are mutually exclusive');
    }

    // ── Parse URL ──────────────────────────────────────────────────────────
    const videoId = extractVideoId(this.url);
    if (!videoId) {
      throw new BgngError(`Invalid YouTube URL: ${this.url}`);
    }
    const canonicalUrl = normalizeYouTubeUrl(videoId);

    // ── Check for duplicates ───────────────────────────────────────────────
    const transcriptsDir = getTranscriptsDir();
    const existing = findExistingTranscript(transcriptsDir, videoId);
    if (existing && !this.force) {
      this.context.stdout.write(
        `${yellow('!')} Already in library: ${bold(existing)}\n` +
        `  Pass ${cyan('--force')} to re-fetch.\n`
      );
      return { slug: path.basename(existing), folderPath: existing };
    }
    if (existing && this.force) {
      rmSync(existing, { recursive: true, force: true });
    }

    // ── Load config + build client ─────────────────────────────────────────
    const config = readConfig();
    const apiKey = resolveApiKey(config);
    const client = new SupadataClient(apiKey);

    const lang = this.lang ?? config.transcriptLang;
    const mode = this.mode ?? config.transcriptMode;

    // ── Fetch metadata ─────────────────────────────────────────────────────
    this.context.stdout.write(`Fetching metadata… `);
    const meta = await withRetry(() => client.getVideoMetadata(canonicalUrl));
    this.context.stdout.write(`${green('✓')}\n`);
    this.context.stdout.write(`  ${bold(meta.title)} — ${dim(meta.channelName)}\n`);

    // ── Fetch transcript ───────────────────────────────────────────────────
    this.context.stdout.write(`Fetching transcript… `);
    const transcriptResponse = await withRetry(() =>
      client.getTranscript({ url: canonicalUrl, lang, mode })
    );
    this.context.stdout.write(`${green('✓')} (${transcriptResponse.content.length} chunks, lang: ${transcriptResponse.lang})\n`);

    // ── Generate paths ─────────────────────────────────────────────────────
    const slug = generateSlug(meta.title, videoId);
    const dateFolder = new Date().toISOString().split('T')[0]!;
    const videoFolder = resolveOutputDir({
      defaultTranscriptsDir: transcriptsDir,
      dateFolder,
      slug,
      outputDir: this.outputDir,
      parentDir: this.into,
    });

    mkdirSync(videoFolder, { recursive: true });

    // ── Write transcript.md ────────────────────────────────────────────────
    const mdContent = formatTranscriptMarkdown(
      transcriptResponse.content,
      meta,
      canonicalUrl
    );
    writeFileSync(path.join(videoFolder, 'transcript.md'), mdContent, 'utf-8');

    // ── Write transcript.txt ───────────────────────────────────────────────
    const txtContent = formatTranscriptPlainText(transcriptResponse.content);
    writeFileSync(path.join(videoFolder, 'transcript.txt'), txtContent, 'utf-8');

    // ── Write meta.json ────────────────────────────────────────────────────
    const relativeFolder = path.join(dateFolder, slug);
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
      folderPath: relativeFolder,
    };
    writeFileSync(
      path.join(videoFolder, 'meta.json'),
      JSON.stringify(transcriptMeta, null, 2) + '\n',
      'utf-8'
    );

    this.context.stdout.write(`Saved to ${dim(videoFolder)}\n`);

    // ── Index into the configured KB backend (local qmd or remote BeginningDB) ──
    if (!this.noIndex) {
      this.context.stdout.write(`Indexing… `);
      const backend = resolveConfiguredKbBackend(this.backend);
      try {
        await backend.indexDocument({
          kbPath: `/transcripts/${dateFolder}/${slug}/transcript.md`,
          content: mdContent,
          metadata: { title: meta.title, channelName: meta.channelName, url: canonicalUrl, dateFolder, slug },
          mirrorByChannel: this.mirrorByChannel,
        });
        this.context.stdout.write(`${green('✓')}\n`);
      } catch (err) {
        this.context.stdout.write(`${yellow('!')} Indexing failed: ${String(err)}\n`);
      } finally {
        await backend.close();
      }
    }

    // ── Summary ────────────────────────────────────────────────────────────
    const duration = formatDuration(meta.duration);
    this.context.stdout.write(`\n${green('✓')} Done — ${bold(meta.title)}\n`);
    this.context.stdout.write(`  Channel:  ${meta.channelName}\n`);
    this.context.stdout.write(`  Duration: ${duration}\n`);
    this.context.stdout.write(`  Chunks:   ${transcriptResponse.content.length}\n`);
    this.context.stdout.write(`  Folder:   ${dim(videoFolder)}\n`);
    if (!this.noIndex) {
      this.context.stdout.write(`\n  Search with: ${cyan(`bgng query "${meta.title.split(' ').slice(0, 3).join(' ')}"`)}\n`);
    }

    return { slug, folderPath: videoFolder };
  }
}

// ──────────────────────────────────────────────
// Helpers
// ──────────────────────────────────────────────

/**
 * Scans existing meta.json files to find a transcript with the given videoId.
 * Returns the folder path string if found, or null.
 */
export function findExistingTranscript(
  transcriptsDir: string,
  videoId: string
): string | null {
  if (!existsSync(transcriptsDir)) return null;

  try {
    const dateFolders = readdirSync(transcriptsDir);
    for (const dateFolder of dateFolders) {
      const datePath = path.join(transcriptsDir, dateFolder);
      const videoFolders = readdirSync(datePath);
      for (const videoFolder of videoFolders) {
        const metaPath = path.join(datePath, videoFolder, 'meta.json');
        if (existsSync(metaPath)) {
          const meta = JSON.parse(readFileSync(metaPath, 'utf-8')) as TranscriptMeta;
          if (meta.videoId === videoId) {
            return path.join(datePath, videoFolder);
          }
        }
      }
    }
  } catch {
    // Ignore scan errors
  }

  return null;
}

function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}
