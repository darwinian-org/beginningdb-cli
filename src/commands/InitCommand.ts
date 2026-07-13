import { Command, Option } from 'clipanion';
import { existsSync, mkdirSync, createReadStream } from 'node:fs';
import * as readline from 'node:readline';
import path from 'node:path';
import {
  getBgngHome,
  getConfigPath,
  getQueuePath,
  getTranscriptsDir,
  getNotesDir,
  getQmdDir,
  getQmdDbPath,
} from '../utils/paths.js';
import { writeConfig, createConfig } from '../services/config.js';
import { BgngError } from '../types.js';
import { green, yellow, bold, cyan } from '../utils/formatting.js';

const QUEUE_TEMPLATE = `# BGNG Queue

## Pending

## Processed
`;

export class InitCommand extends Command {
  static paths = [['init']];

  static usage = Command.Usage({
    description: 'Initialize the bgng workspace and configure your API key',
    details: `
      Creates ~/.bgng/ with the required folder structure, prompts for your
      SupaData API key, validates it, and sets up the local search index.

      Safe to re-run — transcripts are never deleted on reinitialize.
    `,
    examples: [
      ['Interactive setup', 'bgng init'],
      ['Non-interactive (CI)', 'bgng init --api-key sd_live_xxxxx'],
    ],
  });

  apiKey = Option.String('--api-key', {
    description: 'SupaData API key — skips the interactive prompt',
  });

  async execute(): Promise<number> {
    try {
      await this.run();
      return 0;
    } catch (err) {
      if (err instanceof BgngError) {
        this.context.stderr.write(`error: ${err.message}\n`);
        return err.exitCode;
      }
      this.context.stderr.write(`unexpected error: ${String(err)}\n`);
      return 1;
    }
  }

  private async run(): Promise<void> {
    const home = getBgngHome();
    const configPath = getConfigPath();
    const alreadyExists = existsSync(configPath);

    if (alreadyExists) {
      this.context.stdout.write(
        `${yellow('!')} bgng is already initialized at ${bold(home)}\n`
      );
      this.context.stdout.write(
        `  Re-initializing will only update config.json — transcripts are safe.\n\n`
      );
    }

    // ── Get API key ───────────────────────────────────────────────────────
    let apiKey = this.apiKey ?? '';

    if (!apiKey) {
      apiKey = await this.promptApiKey();
    }

    // ── Validate API key ──────────────────────────────────────────────────
    this.context.stdout.write(`\nValidating API key… `);
    const valid = await this.validateApiKey(apiKey);
    if (!valid) {
      throw new BgngError(
        'API key validation failed. Check your key and try again.\n' +
        'Get a key at https://supadata.ai'
      );
    }
    this.context.stdout.write(`${green('✓')}\n`);

    // ── Create directories ────────────────────────────────────────────────
    mkdirSync(getTranscriptsDir(), { recursive: true });
    mkdirSync(getNotesDir(), { recursive: true });
    mkdirSync(getQmdDir(), { recursive: true });

    // ── Write config ──────────────────────────────────────────────────────
    const config = createConfig(apiKey);
    writeConfig(config);

    // ── Initialize qmd store ──────────────────────────────────────────────
    this.context.stdout.write('Setting up local search index… ');
    try {
      const { createStore } = await import('@tobilu/qmd');
      const qmdCollections: Record<string, { path: string; pattern: string }> = {};
      for (const [name, col] of Object.entries(config.collections)) {
        qmdCollections[name] = { path: col.path, pattern: col.pattern ?? '**/*.md' };
      }
      const store = await createStore({
        dbPath: getQmdDbPath(),
        config: { collections: qmdCollections },
      });
      // Set a global context so all searches understand the knowledge base domain
      try {
        await store.setGlobalContext(
          'Personal knowledge base of YouTube transcripts, notes, and documents'
        );
      } catch { /* best-effort — older qmd versions may not support it */ }

      await store.close();
      this.context.stdout.write(`${green('✓')}\n`);
    } catch {
      // qmd init is best-effort; if it fails we still write config
      this.context.stdout.write(`${yellow('!')} qmd init failed — run \`bgng init\` again after installing deps\n`);
    }

    // ── Create queue file ─────────────────────────────────────────────────
    const queuePath = getQueuePath();
    if (!existsSync(queuePath)) {
      const { writeFileSync } = await import('node:fs');
      writeFileSync(queuePath, QUEUE_TEMPLATE, 'utf-8');
    }

    // ── Success ───────────────────────────────────────────────────────────
    this.context.stdout.write(`\n${green('✓')} bgng initialized at ${bold(home)}\n\n`);
    this.context.stdout.write(`Next steps:\n`);
    this.context.stdout.write(`  ${cyan('bgng url <YouTube URL>')}   Fetch and index a transcript\n`);
    this.context.stdout.write(`  ${cyan('bgng queue add <URL>')}     Add URLs to the batch queue\n`);
    this.context.stdout.write(`  ${cyan('bgng url batch-process')}   Process the entire queue\n`);
    this.context.stdout.write(`  ${cyan('bgng query <text>')}        Search your transcript library\n`);
    this.context.stdout.write(`  ${cyan('bgng --help')}              Full command reference\n`);
    this.context.stdout.write('\n');
  }

  private async promptApiKey(): Promise<string> {
    this.context.stdout.write(
      `Enter your SupaData API key ${gray('(get one at https://supadata.ai)')}:\n> `
    );

    return new Promise((resolve, reject) => {
      const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout,
        terminal: false,
      });

      rl.once('line', (line) => {
        rl.close();
        const key = line.trim();
        if (!key) {
          reject(new BgngError('API key cannot be empty.'));
        } else {
          resolve(key);
        }
      });

      rl.once('close', () => {
        // If we never got a line (e.g. piped empty stdin)
      });
    });
  }

  private async validateApiKey(apiKey: string): Promise<boolean> {
    try {
      const testUrl = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
      const params = new URLSearchParams({ url: testUrl, text: 'true' });
      const res = await fetch(
        `https://api.supadata.ai/v1/youtube/transcript?${params}`,
        { headers: { 'x-api-key': apiKey } }
      );
      // 200 = valid key, 202 = valid key (async), 4xx = bad key / bad video
      // We consider 200, 202, and even 404 (video not found) as "key is valid"
      // Only 401/403 indicates an invalid key
      return res.status !== 401 && res.status !== 403;
    } catch {
      // Network error — skip validation, trust the key
      this.context.stdout.write(`${yellow('!')} Could not reach SupaData API — skipping validation\n`);
      return true;
    }
  }
}

function gray(s: string): string {
  return `\x1b[90m${s}\x1b[0m`;
}
