// ABOUTME: `bgng reindex` — update the search index and regenerate embeddings.
// ABOUTME: Supports scoping to a single collection and forcing full re-embedding.

import { Command, Option } from 'clipanion';
import { reindex, closeStore } from '../services/index.js';
import { BgngError } from '../types.js';
import { bold, dim, green, yellow, cyan, Spinner } from '../utils/formatting.js';

export class ReindexCommand extends Command {
  static paths = [['reindex']];

  static usage = Command.Usage({
    description: 'Update the search index and regenerate embeddings',
    details: `
      Scans the file system for new or changed documents, then generates
      embeddings for any content that doesn't have them yet.

      Use ${cyan('--force')} to regenerate all embeddings from scratch (slower).
      Use ${cyan('-c')} to limit the operation to a single collection.
    `,
    examples: [
      ['Incremental update',        'bgng reindex'],
      ['Full rebuild',              'bgng reindex --force'],
      ['Single collection',        'bgng reindex -c notes'],
      ['Force single collection',  'bgng reindex -c transcripts --force'],
    ],
  });

  force = Option.Boolean('--force', false, {
    description: 'Regenerate all embeddings from scratch',
  });

  collection = Option.String('-c,--collection', {
    description: 'Limit reindex to this collection',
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
    const scope = this.collection ? ` ${dim(`(${this.collection})`)}` : '';
    const mode = this.force ? yellow(' [full rebuild]') : '';
    const spinner = new Spinner(process.stderr as NodeJS.WriteStream);

    spinner.start(`Reindexing${scope}${mode}…`);

    try {
      const result = await reindex({ collection: this.collection, force: this.force });
      spinner.succeed(`Reindex complete${scope} — ${bold(String(result.indexed))} file(s) updated, ${bold(String(result.embedded))} embedding(s) generated`);
    } catch (err) {
      spinner.fail(`Reindex failed`);
      throw err;
    }
  }
}
