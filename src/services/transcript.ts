import { type TranscriptChunk, type VideoMetadata } from '../types.js';

// ──────────────────────────────────────────────
// Timestamped Markdown  (transcript.md)
// ──────────────────────────────────────────────

/**
 * Converts transcript chunks into structured, timestamped Markdown.
 *
 * Layout:
 *   YAML frontmatter → # Title → ## [MM:SS] sections every `intervalMs`
 *
 * The H2 headings create natural chunk boundaries that qmd uses for indexing.
 */
export function formatTranscriptMarkdown(
  chunks: TranscriptChunk[],
  meta: VideoMetadata,
  url: string,
  intervalMs: number = 120_000 // 2 minutes
): string {
  const lines: string[] = [];

  // ── Frontmatter ──────────────────────────────────────────────────────────
  lines.push('---');
  lines.push(`title: "${meta.title.replace(/"/g, '\\"')}"`);
  lines.push(`url: ${url}`);
  lines.push(`channel: ${meta.channelName}`);
  lines.push(`date: ${new Date().toISOString().split('T')[0]}`);
  lines.push(`duration: ${meta.duration}`);
  lines.push(`lang: ${chunks[0]?.lang ?? 'en'}`);
  lines.push('---');
  lines.push('');
  lines.push(`# ${meta.title}`);
  lines.push('');

  if (chunks.length === 0) {
    return lines.join('\n');
  }

  let currentBucket = -1;
  let bucketText: string[] = [];
  let pendingBucket = -1;
  let carryCount = 0;
  const maxCarry = 20;

  const flushBucket = () => {
    if (bucketText.length > 0) {
      const text = bucketText.join(' ').replace(/\s+/g, ' ').trim();
      lines.push(text);
      lines.push('');
    }
  };

  const startNewSection = (bucket: number) => {
    currentBucket = bucket;
    pendingBucket = -1;
    carryCount = 0;
    lines.push(`## [${formatTimestamp(bucket * intervalMs)}]`);
    lines.push('');
    bucketText = [];
  };

  for (const chunk of chunks) {
    const bucket = Math.floor(chunk.offset / intervalMs);

    if (bucket !== currentBucket && pendingBucket < 0) {
      // We crossed a boundary — check if we can flush cleanly
      const prose = bucketText.join(' ');
      if (currentBucket < 0 || endsAtSentenceBoundary(prose)) {
        flushBucket();
        startNewSection(bucket);
      } else {
        // Sentence is incomplete — remember where the next section should start
        pendingBucket = bucket;
        carryCount = 0;
      }
    }

    const trimmed = chunk.text.trim();
    if (trimmed) bucketText.push(trimmed);

    // If we're carrying chunks past a boundary, check after each addition
    if (pendingBucket >= 0) {
      carryCount++;
      const prose = bucketText.join(' ');
      if (endsAtSentenceBoundary(prose) || carryCount >= maxCarry) {
        flushBucket();
        startNewSection(pendingBucket);
      }
    }
  }

  // Flush last bucket
  flushBucket();

  return lines.join('\n');
}

// ──────────────────────────────────────────────
// Plain text  (transcript.txt)
// ──────────────────────────────────────────────

/**
 * Produces a plain-text version of the transcript — all chunks joined with
 * spaces, with normalized whitespace. Ideal for piping into other tools.
 */
export function formatTranscriptPlainText(chunks: TranscriptChunk[]): string {
  return chunks
    .map(c => c.text.trim())
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// ──────────────────────────────────────────────
// Helpers
// ──────────────────────────────────────────────

/**
 * Formats a millisecond offset as [MM:SS] or [HH:MM:SS].
 */
export function formatTimestamp(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

function pad(n: number): string {
  return n.toString().padStart(2, '0');
}

/**
 * Returns true if the prose text ends at a sentence boundary — i.e. the last
 * non-whitespace character is sentence-ending punctuation (.!?), optionally
 * followed by a closing quote or bracket.
 */
function endsAtSentenceBoundary(text: string): boolean {
  return /[.!?]['"»)\]]*\s*$/.test(text);
}
