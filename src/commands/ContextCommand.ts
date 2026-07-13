// ABOUTME: `bgng context` subcommands — list, set, remove, global.
// ABOUTME: Context descriptions travel with search results and help LLMs understand content.

import { Command, Option } from 'clipanion';
import {
  listContexts,
  setContext,
  removeContext,
  getGlobalContext,
  setGlobalContext,
  closeStore,
} from '../services/index.js';
import { BgngError } from '../types.js';
import { bold, dim, green, yellow, cyan } from '../utils/formatting.js';

// ──────────────────────────────────────────────
// bgng context list
// ──────────────────────────────────────────────

export class ContextListCommand extends Command {
  static paths = [['context', 'list']];

  static usage = Command.Usage({
    description: 'List all context descriptions attached to indexed paths',
    examples: [
      ['Human-readable', 'bgng context list'],
      ['JSON output',    'bgng context list --json'],
    ],
  });

  json = Option.Boolean('--json', false, {
    description: 'Output as JSON',
  });

  async execute(): Promise<number> {
    try {
      const [contexts, global] = await Promise.all([
        listContexts(),
        getGlobalContext(),
      ]);

      if (this.json) {
        this.context.stdout.write(JSON.stringify({ global: global ?? null, contexts }, null, 2) + '\n');
        return 0;
      }

      if (global) {
        this.context.stdout.write(`${bold('Global context:')}\n  ${dim(global)}\n\n`);
      }

      if (contexts.length === 0) {
        this.context.stdout.write(`${yellow('!')} No path contexts set.\n`);
        return 0;
      }

      this.context.stdout.write(`${bold('Path contexts')} (${contexts.length})\n\n`);
      for (const c of contexts) {
        this.context.stdout.write(`  ${cyan(c.collection)}:${c.path}\n`);
        this.context.stdout.write(`    ${dim(c.context)}\n\n`);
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
// bgng context set
// ──────────────────────────────────────────────

export class ContextSetCommand extends Command {
  static paths = [['context', 'set']];

  static usage = Command.Usage({
    description: 'Set a context description for a collection path',
    details: `
      Context descriptions travel with search results and help downstream tools
      (like LLMs) understand what category of content they are looking at.

      The most specific prefix wins — so a video-level context overrides a
      channel-level one.
    `,
    examples: [
      ['Set video context',   'bgng context set transcripts /2026-04/my-video "Talk about Rust"'],
      ['Set channel context', 'bgng context set transcripts /ThePrimeagen "Primeagen videos"'],
    ],
  });

  collection = Option.String({ required: true });
  contextPath = Option.String({ required: true });
  text = Option.String({ required: true });

  async execute(): Promise<number> {
    try {
      await setContext(this.collection, this.contextPath, this.text);
      this.context.stdout.write(
        `${green('✓')} Context set for ${cyan(this.collection)}:${this.contextPath}\n`
      );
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
// bgng context remove
// ──────────────────────────────────────────────

export class ContextRemoveCommand extends Command {
  static paths = [['context', 'remove']];

  static usage = Command.Usage({
    description: 'Remove a context description from a collection path',
    examples: [
      ['Remove context', 'bgng context remove transcripts /2026-04/my-video'],
    ],
  });

  collection = Option.String({ required: true });
  contextPath = Option.String({ required: true });

  async execute(): Promise<number> {
    try {
      await removeContext(this.collection, this.contextPath);
      this.context.stdout.write(
        `${green('✓')} Context removed for ${cyan(this.collection)}:${this.contextPath}\n`
      );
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
// bgng context global
// ──────────────────────────────────────────────

export class ContextGlobalCommand extends Command {
  static paths = [['context', 'global']];

  static usage = Command.Usage({
    description: 'Get or set the global context description for all collections',
    details: `
      The global context applies to every search across all collections.
      Omit TEXT to print the current value.
    `,
    examples: [
      ['Set global context', 'bgng context global "Personal knowledge base: transcripts and notes"'],
      ['Show current value', 'bgng context global'],
    ],
  });

  text = Option.String({ required: false });

  async execute(): Promise<number> {
    try {
      if (this.text === undefined) {
        const current = await getGlobalContext();
        if (current) {
          this.context.stdout.write(`${current}\n`);
        } else {
          this.context.stdout.write(`${yellow('!')} No global context set.\n`);
        }
      } else {
        await setGlobalContext(this.text);
        this.context.stdout.write(`${green('✓')} Global context updated.\n`);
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
