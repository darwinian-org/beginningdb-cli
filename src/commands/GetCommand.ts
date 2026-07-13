// ABOUTME: `bgng get` — retrieve a single indexed document by path or docid.
// ABOUTME: Supports line-range slicing and JSON output; shows fuzzy suggestions on miss.

import { Command, Option } from 'clipanion';
import { resolveConfiguredKbBackend } from '../services/kb/resolve.js';
import { BgngError } from '../types.js';
import { bold, dim, yellow, cyan } from '../utils/formatting.js';

export class GetCommand extends Command {
  static paths = [['get']];

  static usage = Command.Usage({
    description: 'Retrieve an indexed document by path or docid',
    details: `
      Fetches a document from the local search index by path fragment or
      six-character docid (e.g. #a3f2c1). On a partial match qmd will suggest
      the closest candidates.

      Use ${cyan('bgng list')} to browse available documents.
    `,
    examples: [
      ['By path fragment',  'bgng get "2026-04-13/my-video"'],
      ['By docid',          'bgng get "#a3f2c1"'],
      ['Slice lines',       'bgng get "my-video" --from 20 --lines 50'],
      ['JSON output',       'bgng get "my-video" --json'],
    ],
  });

  pathOrDocid = Option.String({ required: true });

  from = Option.String('--from', {
    description: 'Start at this line number',
  });

  lines = Option.String('--lines', {
    description: 'Maximum number of lines to return',
  });

  json = Option.Boolean('--json', false, {
    description: 'Output as JSON',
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
        this.context.stderr.write(`error: ${err.message}\n`);
        return err.exitCode;
      }
      this.context.stderr.write(`error: ${String(err)}\n`);
      return 1;
    }
  }

  private async run(): Promise<void> {
    const fromLine = this.from ? parseInt(this.from, 10) : undefined;
    const maxLines = this.lines ? parseInt(this.lines, 10) : undefined;

    const backend = resolveConfiguredKbBackend(this.backend);
    let doc;
    try {
      doc = await backend.get({ pathOrDocid: this.pathOrDocid, fromLine, maxLines });
    } finally {
      await backend.close();
    }

    if (!doc.found) {
      this.context.stdout.write(
        `${yellow('!')} Document not found: ${bold(this.pathOrDocid)}\n`
      );
      if (doc.suggestions && doc.suggestions.length > 0) {
        this.context.stdout.write(`\nDid you mean:\n`);
        for (const s of doc.suggestions) {
          this.context.stdout.write(`  ${cyan(s)}\n`);
        }
      }
      return;
    }

    if (this.json) {
      this.context.stdout.write(JSON.stringify({
        path: doc.path,
        title: doc.title,
        body: doc.body,
      }, null, 2) + '\n');
      return;
    }

    if (doc.title) {
      this.context.stdout.write(`${bold(doc.title)}  ${dim(doc.path)}\n\n`);
    } else {
      this.context.stdout.write(`${dim(doc.path)}\n\n`);
    }
    this.context.stdout.write(doc.body + '\n');
  }
}
