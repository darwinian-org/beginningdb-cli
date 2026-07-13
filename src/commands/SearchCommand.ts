// ABOUTME: `bgng search` — fast BM25 keyword search across the transcript library.
// ABOUTME: For higher-quality hybrid search (BM25 + vector + reranking), use `bgng query`.

import { Command, Option } from 'clipanion';
import { resolveConfiguredKbBackend } from '../services/kb/resolve.js';
import { BgngError } from '../types.js';
import { renderSearchResults } from '../utils/formatting.js';

export class SearchCommand extends Command {
  static paths = [['search']];

  static usage = Command.Usage({
    description: 'BM25 full-text search across your transcript library',
    details: `
      Fast keyword search using BM25. Use \`bgng query\` for higher-quality
      hybrid search (BM25 + vector + re-ranking).
    `,
    examples: [
      ['Search for a topic', 'bgng search "dependency injection"'],
      ['Limit results', 'bgng search "typescript" -n 10'],
      ['JSON output', 'bgng search "react hooks" --json'],
    ],
  });

  query = Option.String({ required: true });

  n = Option.String('-n', '5', {
    description: 'Number of results to return',
  });

  json = Option.Boolean('--json', false, {
    description: 'Output as JSON',
  });

  full = Option.Boolean('--full', false, {
    description: 'Show full document content instead of a snippet',
  });

  collection = Option.String('-c,--collection', {
    description: 'Search only this collection (default: all)',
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

  protected async run(): Promise<void> {
    const limit = parseInt(this.n, 10);
    const backend = resolveConfiguredKbBackend(this.backend);
    try {
      const results = await backend.searchLex({ query: this.query, limit, collection: this.collection });
      renderSearchResults(results, this.query, { json: this.json, full: this.full }, this.context.stdout);
    } finally {
      await backend.close();
    }
  }
}
