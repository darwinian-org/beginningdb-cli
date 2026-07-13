// ABOUTME: `bgng query` — hybrid search using BM25 + vector + query expansion + re-ranking.
// ABOUTME: For fast keyword-only search, use `bgng search`.

import { Command, Option } from 'clipanion';
import { resolveConfiguredKbBackend } from '../services/kb/resolve.js';
import { BgngError } from '../types.js';
import { renderSearchResults, cyan } from '../utils/formatting.js';

export class QueryCommand extends Command {
  static paths = [['query']];

  static usage = Command.Usage({
    description: 'Hybrid search (BM25 + vector + re-ranking) — best quality',
    details: `
      Uses qmd's full hybrid search pipeline for the highest quality results.
      Slower than \`bgng search\` on large libraries, but more semantically aware.

      For quick keyword lookups, use ${cyan('bgng search')}.
    `,
    examples: [
      ['Hybrid search', 'bgng query "how to handle async errors in typescript"'],
      ['Limit results', 'bgng query "rust ownership" -n 3'],
      ['JSON output', 'bgng query "react server components" --json'],
      ['Disambiguate topic', 'bgng query "performance" --intent "web development"'],
      ['Show score traces', 'bgng query "closures" --explain'],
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

  minScore = Option.String('--min-score', {
    description: 'Minimum relevance score (0–1)',
  });

  collection = Option.String('-c,--collection', {
    description: 'Search only this collection (default: all)',
  });

  intent = Option.String('--intent', {
    description: 'Domain hint to disambiguate the query (e.g. "web development")',
  });

  explain = Option.Boolean('--explain', false, {
    description: 'Show RRF and re-rank score breakdown for each result',
  });

  noRerank = Option.Boolean('--no-rerank', false, {
    description: 'Skip LLM re-ranking for faster results',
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
    const limit = parseInt(this.n, 10);
    const minScore = this.minScore ? parseFloat(this.minScore) : undefined;

    const backend = resolveConfiguredKbBackend(this.backend);
    try {
      const results = await backend.query({
        query: this.query,
        limit,
        minScore,
        collection: this.collection,
        intent: this.intent,
        explain: this.explain || undefined,
        rerank: this.noRerank ? false : undefined,
      });
      renderSearchResults(results, this.query, { json: this.json, full: this.full }, this.context.stdout);
    } finally {
      await backend.close();
    }
  }
}
