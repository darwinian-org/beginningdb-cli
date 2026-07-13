// ABOUTME: `bgng collection` subcommands — list, add, and remove knowledge base collections.
// ABOUTME: Collections persist in config.json; each maps to a directory qmd watches.

import { Command, Option } from 'clipanion';
import { readConfig, writeConfig } from '../services/config.js';
import { closeStore, getIndexStatus } from '../services/index.js';
import { BgngError } from '../types.js';
import { bold, dim, green, yellow, cyan } from '../utils/formatting.js';

// ──────────────────────────────────────────────
// bgng collection list
// ──────────────────────────────────────────────

export class CollectionListCommand extends Command {
  static paths = [['collection', 'list']];

  static usage = Command.Usage({
    description: 'List all registered knowledge base collections',
    examples: [
      ['Human-readable', 'bgng collection list'],
      ['JSON output',    'bgng collection list --json'],
    ],
  });

  json = Option.Boolean('--json', false, {
    description: 'Output as JSON',
  });

  async execute(): Promise<number> {
    try {
      const config = readConfig();
      const status = await getIndexStatus().catch(() => ({ collections: [] }));
      const docCounts = new Map(
        (status.collections ?? []).map(c => [c.name, c.docCount])
      );

      if (this.json) {
        const out = Object.entries(config.collections).map(([name, col]) => ({
          name,
          path: col.path,
          pattern: col.pattern ?? '**/*.md',
          includeByDefault: col.includeByDefault ?? true,
          docCount: docCounts.get(name) ?? 0,
        }));
        this.context.stdout.write(JSON.stringify(out, null, 2) + '\n');
        return 0;
      }

      this.context.stdout.write(`${bold('Collections')}\n\n`);
      for (const [name, col] of Object.entries(config.collections)) {
        const count = docCounts.get(name) ?? '?';
        const defaultTag = (col.includeByDefault ?? true) ? '' : dim(' (not in default search)');
        this.context.stdout.write(
          `  ${cyan(name)}${defaultTag}\n` +
          `    Path:     ${dim(col.path)}\n` +
          `    Pattern:  ${col.pattern ?? '**/*.md'}\n` +
          `    Indexed:  ${green(String(count))} document(s)\n\n`
        );
      }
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
}

// ──────────────────────────────────────────────
// bgng collection add
// ──────────────────────────────────────────────

export class CollectionAddCommand extends Command {
  static paths = [['collection', 'add']];

  static usage = Command.Usage({
    description: 'Register a directory as a named collection',
    examples: [
      ['Add notes dir',     'bgng collection add notes ~/Documents/Notes'],
      ['Custom pattern',    'bgng collection add code ~/Projects --pattern "**/*.{ts,js}"'],
      ['Opt-out of default','bgng collection add archive ~/Archive --no-default'],
    ],
  });

  name = Option.String({ required: true });

  collectionPath = Option.String({ required: true });

  pattern = Option.String('--pattern', {
    description: 'Glob pattern for files to index (default: **/*.md)',
  });

  noDefault = Option.Boolean('--no-default', false, {
    description: 'Exclude from default search scope (must use -c to query)',
  });

  async execute(): Promise<number> {
    try {
      const config = readConfig();

      if (this.name in config.collections) {
        this.context.stdout.write(
          `${yellow('!')} Collection ${bold(this.name)} already exists. Updating path and pattern.\n`
        );
      }

      config.collections[this.name] = {
        path: this.collectionPath,
        pattern: this.pattern ?? '**/*.md',
        includeByDefault: !this.noDefault,
      };

      writeConfig(config);
      this.context.stdout.write(
        `${green('✓')} Collection ${bold(this.name)} registered.\n` +
        `  Path:    ${dim(this.collectionPath)}\n` +
        `  Pattern: ${this.pattern ?? '**/*.md'}\n\n` +
        `  Run ${cyan('bgng reindex')} to index the new collection.\n`
      );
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

// ──────────────────────────────────────────────
// bgng collection remove
// ──────────────────────────────────────────────

export class CollectionRemoveCommand extends Command {
  static paths = [['collection', 'remove']];

  static usage = Command.Usage({
    description: 'Unregister a collection (does not delete files)',
    examples: [
      ['Remove a collection', 'bgng collection remove archive'],
    ],
  });

  name = Option.String({ required: true });

  async execute(): Promise<number> {
    try {
      const config = readConfig();

      if (!(this.name in config.collections)) {
        this.context.stderr.write(`error: Collection "${this.name}" not found.\n`);
        return 1;
      }

      delete config.collections[this.name];
      writeConfig(config);

      this.context.stdout.write(
        `${green('✓')} Collection ${bold(this.name)} removed from config.\n` +
        `  Files on disk are untouched.\n`
      );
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
