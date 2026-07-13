import { Command, Option } from 'clipanion';
import { existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { getBgngHome, getTranscriptsDir, getQmdDir } from '../utils/paths.js';
import { readQueue } from '../services/queue.js';
import { getIndexStatus, closeStore } from '../services/index.js';
import { isInitialized } from '../services/config.js';
import { BgngError } from '../types.js';
import { bold, green, yellow, dim, cyan } from '../utils/formatting.js';

export class StatusCommand extends Command {
  static paths = [['status']];

  static usage = Command.Usage({
    description: 'Show library health and stats',
    examples: [
      ['Human-readable', 'bgng status'],
      ['JSON output', 'bgng status --json'],
    ],
  });

  json = Option.Boolean('--json', false, {
    description: 'Output as JSON',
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
      this.context.stderr.write(`error: ${String(err)}\n`);
      return 1;
    } finally {
      await closeStore();
    }
  }

  private async run(): Promise<void> {
    if (!isInitialized()) {
      this.context.stdout.write(
        `${yellow('!')} bgng is not initialized. Run ${cyan('bgng init')} to get started.\n`
      );
      return;
    }

    const home = getBgngHome();
    const transcriptsDir = getTranscriptsDir();

    // Count transcript folders on disk
    let transcriptCount = 0;
    if (existsSync(transcriptsDir)) {
      for (const dateFolder of readdirSync(transcriptsDir)) {
        const datePath = path.join(transcriptsDir, dateFolder);
        try {
          transcriptCount += readdirSync(datePath).length;
        } catch { /* ignore */ }
      }
    }

    // Queue stats
    const queue = readQueue();

    // Disk usage of ~/.bgng/
    const diskBytes = dirSize(home);
    const diskMb = (diskBytes / 1024 / 1024).toFixed(1);

    // qmd index status
    let indexedDocuments = 0;
    let embeddingsUpToDate = false;
    let collections: Array<{ name: string; docCount: number }> = [];
    try {
      ({ indexedDocuments, embeddingsUpToDate, collections = [] } = await getIndexStatus());
    } catch { /* qmd may not be initialized yet */ }

    if (this.json) {
      this.context.stdout.write(JSON.stringify({
        initialized: true,
        home,
        transcriptsOnDisk: transcriptCount,
        indexedDocuments,
        embeddingsUpToDate,
        collections,
        queuePending: queue.pending.length,
        queueProcessed: queue.processed.length,
        diskUsageMb: parseFloat(diskMb),
      }, null, 2) + '\n');
      return;
    }

    this.context.stdout.write(`${bold('bgng')} status\n\n`);
    this.context.stdout.write(`  Home:          ${dim(home)}\n`);
    this.context.stdout.write(`  Transcripts:   ${green(String(transcriptCount))} on disk\n`);
    this.context.stdout.write(`  Indexed:       ${green(String(indexedDocuments))} documents`);
    this.context.stdout.write(
      embeddingsUpToDate
        ? `  ${green('(embeddings up to date)')}\n`
        : `  ${yellow('(embeddings outdated — run bgng url or bgng url batch-process)')}\n`
    );
    if (collections.length > 0) {
      this.context.stdout.write(`  Collections:\n`);
      for (const col of collections) {
        this.context.stdout.write(`    ${cyan(col.name)}  ${dim(`${col.docCount} doc(s)`)}\n`);
      }
    }
    this.context.stdout.write(`  Queue pending: ${queue.pending.length > 0 ? yellow(String(queue.pending.length)) : '0'}\n`);
    this.context.stdout.write(`  Queue done:    ${queue.processed.length}\n`);
    this.context.stdout.write(`  Disk usage:    ${diskMb} MB\n`);
    this.context.stdout.write('\n');
  }
}

function dirSize(dir: string): number {
  if (!existsSync(dir)) return 0;
  let total = 0;
  try {
    for (const entry of readdirSync(dir)) {
      const full = path.join(dir, entry);
      const st = statSync(full);
      if (st.isDirectory()) total += dirSize(full);
      else total += st.size;
    }
  } catch { /* ignore permission errors */ }
  return total;
}
