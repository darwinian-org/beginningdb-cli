import { homedir } from 'node:os';
import path from 'node:path';

/**
 * Returns the bgng home directory.
 * Resolution order:
 *   1. BGNG_HOME environment variable
 *   2. ~/.bgng (default)
 */
export function getBgngHome(): string {
  return process.env['BGNG_HOME'] ?? path.join(homedir(), '.bgng');
}

/**
 * Returns the canonical bgdb home directory.
 * Resolution order:
 *   1. BGDB_HOME environment variable
 *   2. ~/.bgdb (default)
 */
export function getBgdbHome(): string {
  return process.env['BGDB_HOME'] ?? path.join(homedir(), '.bgdb');
}

export function getConfigPath(): string {
  return path.join(getBgngHome(), 'config.json');
}

export function getQueuePath(): string {
  return path.join(getBgngHome(), 'queue.md');
}

export function getTranscriptsDir(): string {
  return path.join(getBgngHome(), 'transcripts');
}

export function getNotesDir(): string {
  return path.join(getBgngHome(), 'notes');
}

/**
 * Resolves the final output directory for a transcript.
 *   outputDir set → files go there directly (flat, exact path).
 *   parentDir set → date/slug subfolder is created under parentDir.
 *   neither      → date/slug subfolder under defaultTranscriptsDir.
 * If both outputDir and parentDir are set, outputDir wins; callers should
 * validate mutual exclusion before calling this resolver.
 */
export function resolveOutputDir(opts: {
  defaultTranscriptsDir: string;
  dateFolder: string;
  slug: string;
  outputDir?: string;
  parentDir?: string;
}): string {
  if (opts.outputDir) return opts.outputDir;
  const base = opts.parentDir ?? opts.defaultTranscriptsDir;
  return path.join(base, opts.dateFolder, opts.slug);
}

export function getQmdDir(): string {
  return path.join(getBgngHome(), '.qmd');
}

export function getQmdDbPath(): string {
  return path.join(getQmdDir(), 'index.sqlite');
}
