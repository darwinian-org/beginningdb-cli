import { writeFileSync, renameSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { getQueuePath } from '../utils/paths.js';

// ──────────────────────────────────────────────
// Types
// ──────────────────────────────────────────────

export interface QueueState {
  pending: string[];
  processed: ProcessedEntry[];
}

export interface ProcessedEntry {
  url: string;
  title: string;
  date: string;
}

// ──────────────────────────────────────────────
// Parser
// ──────────────────────────────────────────────

export function parseQueue(content: string): QueueState {
  const pending: string[] = [];
  const processed: ProcessedEntry[] = [];
  let section: 'none' | 'pending' | 'processed' = 'none';

  for (const line of content.split('\n')) {
    const trimmed = line.trim();

    if (trimmed === '## Pending') { section = 'pending'; continue; }
    if (trimmed === '## Processed') { section = 'processed'; continue; }

    if (section === 'pending' && trimmed.startsWith('- ')) {
      const url = trimmed.slice(2).trim();
      if (url) pending.push(url);
    }

    if (section === 'processed' && trimmed.startsWith('- [x] ')) {
      const match = trimmed.match(
        /^- \[x\] (\S+)\s*—\s*"(.+?)"\s*\((\d{4}-\d{2}-\d{2})\)$/
      );
      if (match) {
        processed.push({ url: match[1]!, title: match[2]!, date: match[3]! });
      }
    }
  }

  return { pending, processed };
}

// ──────────────────────────────────────────────
// Serializer
// ──────────────────────────────────────────────

export function serializeQueue(state: QueueState): string {
  const lines = ['# BGNG Queue', '', '## Pending', ''];

  for (const url of state.pending) {
    lines.push(`- ${url}`);
  }

  lines.push('', '## Processed', '');

  for (const entry of state.processed) {
    lines.push(`- [x] ${entry.url} — "${entry.title}" (${entry.date})`);
  }

  lines.push(''); // trailing newline
  return lines.join('\n');
}

// ──────────────────────────────────────────────
// Atomic write (crash-safe)
// ──────────────────────────────────────────────

export function atomicWrite(filePath: string, content: string): void {
  const tmpPath = path.join(
    path.dirname(filePath),
    `.queue.md.tmp.${process.pid}`
  );
  writeFileSync(tmpPath, content, 'utf-8');
  renameSync(tmpPath, filePath);
}

// ──────────────────────────────────────────────
// High-level helpers
// ──────────────────────────────────────────────

export function readQueue(): QueueState {
  const queuePath = getQueuePath();
  if (!existsSync(queuePath)) {
    return { pending: [], processed: [] };
  }
  return parseQueue(readFileSync(queuePath, 'utf-8'));
}

export function saveQueue(state: QueueState): void {
  atomicWrite(getQueuePath(), serializeQueue(state));
}

/**
 * Adds a URL to the pending section if not already present.
 * Returns true if added, false if it was already in the queue (pending or processed).
 */
export function addToQueue(url: string): boolean {
  const state = readQueue();
  const alreadyPending = state.pending.includes(url);
  const alreadyProcessed = state.processed.some(e => e.url === url);

  if (alreadyPending || alreadyProcessed) return false;

  state.pending.push(url);
  saveQueue(state);
  return true;
}

/**
 * Marks a pending URL as processed, moving it from Pending → Processed.
 */
export function markProcessed(url: string, title: string): void {
  const state = readQueue();
  state.pending = state.pending.filter(u => u !== url);
  state.processed.push({
    url,
    title,
    date: new Date().toISOString().split('T')[0]!,
  });
  saveQueue(state);
}
