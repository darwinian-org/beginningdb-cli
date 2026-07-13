// ABOUTME: Terminal output helpers — colors, spinners, simple progress display.
// ABOUTME: All output goes through these helpers so commands stay testable.

// ANSI color codes
const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';
const DIM = '\x1b[2m';
const GREEN = '\x1b[32m';
const YELLOW = '\x1b[33m';
const RED = '\x1b[31m';
const CYAN = '\x1b[36m';
const GRAY = '\x1b[90m';

export function bold(s: string): string {
  return `${BOLD}${s}${RESET}`;
}

export function dim(s: string): string {
  return `${DIM}${s}${RESET}`;
}

export function green(s: string): string {
  return `${GREEN}${s}${RESET}`;
}

export function yellow(s: string): string {
  return `${YELLOW}${s}${RESET}`;
}

export function red(s: string): string {
  return `${RED}${s}${RESET}`;
}

export function cyan(s: string): string {
  return `${CYAN}${s}${RESET}`;
}

export function gray(s: string): string {
  return `${GRAY}${s}${RESET}`;
}

// ──────────────────────────────────────────────
// Text helpers
// ──────────────────────────────────────────────

/**
 * Removes YAML frontmatter (delimited by ---) and trims leading whitespace.
 */
export function stripFrontmatter(text: string): string {
  const match = text.match(/^---\n[\s\S]*?\n---\n*/);
  if (!match) return text;
  return text.slice(match[0].length).trim();
}

// ──────────────────────────────────────────────
// Spinner
// ──────────────────────────────────────────────

const SPINNER_FRAMES = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];

export class Spinner {
  private frame = 0;
  private interval: NodeJS.Timeout | null = null;
  private stream: NodeJS.WriteStream;

  constructor(stream: NodeJS.WriteStream = process.stderr) {
    this.stream = stream;
  }

  start(message: string): void {
    if (!this.stream.isTTY) return; // Don't spin in non-interactive terminals
    process.stdout.write('\x1b[?25l'); // hide cursor
    this.interval = setInterval(() => {
      const frame = SPINNER_FRAMES[this.frame % SPINNER_FRAMES.length];
      this.stream.write(`\r${cyan(frame!)} ${message}`);
      this.frame++;
    }, 80);
  }

  stop(finalMessage?: string): void {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }
    if (this.stream.isTTY) {
      this.stream.write('\r\x1b[K'); // clear line
      process.stdout.write('\x1b[?25h'); // show cursor
    }
    if (finalMessage) {
      this.stream.write(`${finalMessage}\n`);
    }
  }

  succeed(message: string): void {
    this.stop(`${green('✓')} ${message}`);
  }

  fail(message: string): void {
    this.stop(`${red('✗')} ${message}`);
  }
}

// ──────────────────────────────────────────────
// Search result renderer
// ──────────────────────────────────────────────

// Lazy import to avoid circular dependencies — formatting.ts must not depend on
// services/index.ts at the module level.
type SearchResult = {
  path: string;
  title: string;
  score: number;
  content: string;
  context?: string;
};

/**
 * Renders an array of search results to the given output stream.
 * Shared by SearchCommand (BM25) and QueryCommand (hybrid).
 */
export function renderSearchResults(
  results: SearchResult[],
  query: string,
  opts: { json: boolean; full: boolean },
  out: NodeJS.WritableStream
): void {
  if (opts.json) {
    out.write(JSON.stringify(results, null, 2) + '\n');
    return;
  }

  if (results.length === 0) {
    out.write(`${yellow('!')} No results for: ${bold(query)}\n`);
    return;
  }

  out.write(`${green(`${results.length} result(s)`)} for ${bold(`"${query}"`)}\n\n`);

  for (let i = 0; i < results.length; i++) {
    const r = results[i]!;
    const score = typeof r.score === 'number' ? r.score.toFixed(3) : '—';
    const heading = r.context ?? r.title ?? dim(r.path);

    out.write(`${cyan(`${i + 1}.`)} ${heading}  ${dim(`score: ${score}`)}\n`);

    const body = stripFrontmatter(r.content ?? '');
    const snippet = opts.full
      ? body
      : body.slice(0, 300).replace(/\n/g, ' ') + (body.length > 300 ? '…' : '');

    if (snippet) {
      out.write(`   ${dim(snippet)}\n`);
    }
    out.write('\n');
  }
}

// ──────────────────────────────────────────────
// Simple table formatter
// ──────────────────────────────────────────────

export function formatTable(rows: string[][]): string {
  if (rows.length === 0) return '';
  const colWidths = rows[0]!.map((_, i) =>
    Math.max(...rows.map(r => (r[i] ?? '').length))
  );
  return rows
    .map(row => row.map((cell, i) => cell.padEnd(colWidths[i]!)).join('  '))
    .join('\n');
}
