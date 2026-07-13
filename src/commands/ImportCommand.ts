// ABOUTME: `bgng import` — add a local file or directory to the knowledge base as a collection.
// ABOUTME: Registers the path in config, sets optional context, and indexes the content.

import { Command, Option } from 'clipanion';
import { existsSync, mkdirSync, copyFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { readConfig, writeConfig } from '../services/config.js';
import { reindex, setContext, closeStore } from '../services/index.js';
import { getBgngHome } from '../utils/paths.js';
import { BgngError } from '../types.js';
import { bold, dim, green, yellow, cyan, Spinner } from '../utils/formatting.js';

export class ImportCommand extends Command {
  static paths = [['import']];

  static usage = Command.Usage({
    description: 'Import a file or directory into the knowledge base',
    details: `
      Registers the given path as a qmd collection (or adds a single file to
      an existing collection) and optionally indexes it immediately.

      When PATH is a directory it is registered as-is (no copy). When PATH is a
      single file it is copied into ${cyan('~/.bgng/<collection>/')} first.

      Use ${cyan('--collection')} to specify which collection receives the content
      (defaults to "notes"). Use ${cyan('--pattern')} to override the default file
      glob (default: **/*.md).
    `,
    examples: [
      ['Import a directory',    'bgng import ~/Documents/Notes --collection notes'],
      ['Import a single file',  'bgng import ./meeting-notes.md'],
      ['Custom glob',           'bgng import ~/Projects/docs --pattern "**/*.{md,txt}"'],
      ['Add context',           'bgng import ~/Docs --context "Project documentation"'],
      ['Skip auto-index',       'bgng import ~/Notes --no-index'],
    ],
  });

  importPath = Option.String({ required: true });

  collection = Option.String('--collection', 'notes', {
    description: 'Target collection name (default: notes)',
  });

  pattern = Option.String('--pattern', {
    description: 'Glob pattern for files to index (default: **/*.md)',
  });

  contextText = Option.String('--context', {
    description: 'Context description for this import',
  });

  noIndex = Option.Boolean('--no-index', false, {
    description: 'Register without indexing (index later with bgng reindex)',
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
    const resolved = path.resolve(this.importPath);

    if (!existsSync(resolved)) {
      throw new BgngError(`Path does not exist: ${resolved}`);
    }

    const stat = statSync(resolved);
    const config = readConfig();
    let collectionPath: string;

    if (stat.isDirectory()) {
      // Register the directory directly as a collection
      collectionPath = resolved;
    } else {
      // Copy the file into the collection directory inside ~/.bgng/
      const targetDir = path.join(getBgngHome(), this.collection);
      mkdirSync(targetDir, { recursive: true });
      const dest = path.join(targetDir, path.basename(resolved));
      copyFileSync(resolved, dest);
      collectionPath = targetDir;
      this.context.stdout.write(`${green('✓')} Copied ${dim(path.basename(resolved))} → ${dim(targetDir)}\n`);
    }

    // Register or update the collection in config
    const isNew = !(this.collection in config.collections);
    config.collections[this.collection] = {
      path: collectionPath,
      pattern: this.pattern ?? config.collections[this.collection]?.pattern ?? '**/*.md',
      includeByDefault: config.collections[this.collection]?.includeByDefault ?? true,
    };
    writeConfig(config);

    this.context.stdout.write(
      `${green('✓')} Collection ${bold(this.collection)} ${isNew ? 'registered' : 'updated'}.\n` +
      `  Path:    ${dim(collectionPath)}\n` +
      `  Pattern: ${this.pattern ?? '**/*.md'}\n`
    );

    // Set context if provided
    if (this.contextText) {
      await setContext(this.collection, '/', this.contextText);
      this.context.stdout.write(`  Context: ${dim(this.contextText)}\n`);
    }

    // Index unless --no-index
    if (!this.noIndex) {
      this.context.stdout.write('\n');
      const spinner = new Spinner(process.stderr as NodeJS.WriteStream);
      spinner.start(`Indexing ${bold(this.collection)}…`);
      try {
        const result = await reindex({ collection: this.collection });
        spinner.succeed(`Indexed — ${bold(String(result.indexed))} file(s), ${bold(String(result.embedded))} embedding(s)`);
      } catch (err) {
        spinner.fail(`Indexing failed`);
        this.context.stdout.write(`${yellow('!')} Run ${cyan(`bgng reindex -c ${this.collection}`)} to retry.\n`);
      }
    } else {
      this.context.stdout.write(
        `\n  Run ${cyan(`bgng reindex -c ${this.collection}`)} to index the content.\n`
      );
    }
  }
}
