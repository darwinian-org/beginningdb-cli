import { Command, Option } from 'clipanion';
import * as readline from 'node:readline';
import { isYouTubeUrl } from '../utils/youtube.js';
import { addToQueue } from '../services/queue.js';
import { BgngError } from '../types.js';
import { green, yellow } from '../utils/formatting.js';

export class QueueAddCommand extends Command {
  static paths = [['queue', 'add']];

  static usage = Command.Usage({
    description: 'Add a YouTube URL to the batch processing queue',
    details: `
      Appends a URL to the Pending section of queue.md.
      Skips duplicates (both pending and already-processed URLs).

      Supports piping multiple URLs from stdin:
        cat urls.txt | bgng queue add -
    `,
    examples: [
      ['Add a single URL', 'bgng queue add https://youtu.be/dQw4w9WgXcQ'],
      ['Pipe multiple URLs', 'cat urls.txt | bgng queue add -'],
    ],
  });

  url = Option.String({ required: true });

  async execute(): Promise<number> {
    try {
      if (this.url === '-') {
        await this.addFromStdin();
      } else {
        this.addSingle(this.url);
      }
      return 0;
    } catch (err) {
      if (err instanceof BgngError) {
        this.context.stderr.write(`error: ${err.message}\n`);
        return err.exitCode;
      }
      this.context.stderr.write(`error: ${String(err)}\n`);
      return 1;
    }
  }

  private addSingle(url: string): void {
    if (!isYouTubeUrl(url)) {
      throw new BgngError(`Not a YouTube URL: ${url}`);
    }
    const added = addToQueue(url);
    if (added) {
      this.context.stdout.write(`${green('✓')} Added: ${url}\n`);
    } else {
      this.context.stdout.write(`${yellow('!')} Already in queue: ${url}\n`);
    }
  }

  private async addFromStdin(): Promise<void> {
    const rl = readline.createInterface({ input: process.stdin });
    let added = 0;
    let skipped = 0;

    for await (const line of rl) {
      const url = line.trim();
      if (!url) continue;
      if (!isYouTubeUrl(url)) {
        this.context.stdout.write(`${yellow('!')} Skipping (not a YouTube URL): ${url}\n`);
        skipped++;
        continue;
      }
      const didAdd = addToQueue(url);
      if (didAdd) {
        this.context.stdout.write(`${green('✓')} Added: ${url}\n`);
        added++;
      } else {
        this.context.stdout.write(`${yellow('!')} Already in queue: ${url}\n`);
        skipped++;
      }
    }

    this.context.stdout.write(`\nDone — ${added} added, ${skipped} skipped.\n`);
  }
}
