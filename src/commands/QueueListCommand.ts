import { Command, Option } from 'clipanion';
import { readQueue } from '../services/queue.js';
import { BgngError } from '../types.js';
import { bold, dim, cyan, green } from '../utils/formatting.js';

export class QueueListCommand extends Command {
  static paths = [['queue', 'list']];

  static usage = Command.Usage({
    description: 'List URLs in the queue',
    examples: [
      ['Show all', 'bgng queue list'],
      ['Pending only', 'bgng queue list --pending'],
      ['JSON output', 'bgng queue list --json'],
    ],
  });

  pending = Option.Boolean('--pending', false, {
    description: 'Show only pending URLs',
  });

  processed = Option.Boolean('--processed', false, {
    description: 'Show only processed URLs',
  });

  json = Option.Boolean('--json', false, {
    description: 'Output as JSON',
  });

  async execute(): Promise<number> {
    try {
      const state = readQueue();

      if (this.json) {
        const out: Record<string, unknown> = {};
        if (!this.processed) out['pending'] = state.pending;
        if (!this.pending) out['processed'] = state.processed;
        this.context.stdout.write(JSON.stringify(out, null, 2) + '\n');
        return 0;
      }

      const showPending = !this.processed;
      const showProcessed = !this.pending;

      if (showPending) {
        this.context.stdout.write(`${bold('Pending')} (${state.pending.length})\n`);
        if (state.pending.length === 0) {
          this.context.stdout.write(`  ${dim('(empty)')}\n`);
        } else {
          for (const url of state.pending) {
            this.context.stdout.write(`  ${cyan('·')} ${url}\n`);
          }
        }
      }

      if (showPending && showProcessed) {
        this.context.stdout.write('\n');
      }

      if (showProcessed) {
        this.context.stdout.write(`${bold('Processed')} (${state.processed.length})\n`);
        if (state.processed.length === 0) {
          this.context.stdout.write(`  ${dim('(empty)')}\n`);
        } else {
          for (const entry of state.processed) {
            this.context.stdout.write(
              `  ${green('✓')} ${dim(entry.date)}  "${entry.title}"  ${dim(entry.url)}\n`
            );
          }
        }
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
}
