// ABOUTME: qmd store singleton and search/index operations for the bgng knowledge base.
// ABOUTME: Collections are driven from config; store is lazy-loaded on first access.

import { getQmdDbPath } from '../utils/paths.js';
import { readConfig } from './config.js';

// ──────────────────────────────────────────────
// Store singleton (lazy — qmd loads GGUF models on first access)
// ──────────────────────────────────────────────

// We use `any` here because @tobilu/qmd may not ship types yet
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let _store: any = null;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function getStore(): Promise<any> {
  if (_store) return _store;

  const { createStore } = await import('@tobilu/qmd');
  const config = readConfig();

  const qmdCollections: Record<string, { path: string; pattern: string }> = {};
  for (const [name, col] of Object.entries(config.collections)) {
    qmdCollections[name] = {
      path: col.path,
      pattern: col.pattern ?? '**/*.md',
    };
  }

  _store = await createStore({
    dbPath: getQmdDbPath(),
    config: { collections: qmdCollections },
  });

  return _store;
}

export async function closeStore(): Promise<void> {
  if (_store) {
    await _store.close();
    _store = null;
  }
}

// ──────────────────────────────────────────────
// Index a single transcript after save
// ──────────────────────────────────────────────

export async function indexTranscript(
  videoTitle: string,
  channelName: string,
  url: string,
  dateFolder: string,
  slug: string
): Promise<void> {
  const store = await getStore();

  // Re-scan filesystem for new files
  await store.update({ collections: ['transcripts'] });

  // Generate embeddings for new content only
  await store.embed({ force: false });

  // Channel-level context (applies to all videos from this channel)
  await store.addContext(
    'transcripts',
    `/${channelName}`,
    `YouTube channel: ${channelName}`
  );

  // Video-level context (more specific, wins over channel context)
  await store.addContext(
    'transcripts',
    `/${dateFolder}/${slug}`,
    `YouTube transcript: "${videoTitle}" by ${channelName} (${url})`
  );
}

// ──────────────────────────────────────────────
// Bulk index pass (used by --no-index batch)
// ──────────────────────────────────────────────

export async function indexTranscriptBulk(): Promise<void> {
  const store = await getStore();
  await store.update({ collections: ['transcripts'] });
  await store.embed({ force: false });
}

// ──────────────────────────────────────────────
// Search
// ──────────────────────────────────────────────

export interface SearchResult {
  path: string;
  title: string;
  score: number;
  content: string;
  context?: string;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapSearchResult(r: Record<string, any>): SearchResult {
  return {
    path: r.displayPath ?? r.file ?? '',
    title: r.title ?? '',
    score: r.score ?? 0,
    content: r.bestChunk ?? r.body ?? '',
    context: r.context,
  };
}

export async function searchTranscripts(opts: {
  query: string;
  limit: number;
  collection?: string;
  minScore?: number;
  intent?: string;
  explain?: boolean;
  rerank?: boolean;
}): Promise<SearchResult[]> {
  const store = await getStore();

  const raw = await store.search({
    query: opts.query,
    limit: opts.limit,
    ...(opts.collection !== undefined && { collection: opts.collection }),
    ...(opts.minScore !== undefined && { minScore: opts.minScore }),
    ...(opts.intent !== undefined && { intent: opts.intent }),
    ...(opts.explain !== undefined && { explain: opts.explain }),
    ...(opts.rerank !== undefined && { rerank: opts.rerank }),
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (raw as any[]).map(mapSearchResult);
}

export async function searchTranscriptsLex(opts: {
  query: string;
  limit: number;
  collection?: string;
}): Promise<SearchResult[]> {
  const store = await getStore();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const raw = await store.searchLex(opts.query, {
    limit: opts.limit,
    ...(opts.collection !== undefined && { collection: opts.collection }),
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (raw as any[]).map(mapSearchResult);
}

// ──────────────────────────────────────────────
// Context management
// ──────────────────────────────────────────────

export interface ContextEntry {
  collection: string;
  path: string;
  context: string;
}

export async function listContexts(): Promise<ContextEntry[]> {
  const store = await getStore();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const raw = await store.listContexts() as any[];
  return raw.map(c => ({
    collection: c.collection as string,
    path: c.path as string,
    context: c.context as string,
  }));
}

export async function setContext(collection: string, path: string, text: string): Promise<void> {
  const store = await getStore();
  await store.addContext(collection, path, text);
}

export async function removeContext(collection: string, path: string): Promise<void> {
  const store = await getStore();
  await store.removeContext(collection, path);
}

export async function getGlobalContext(): Promise<string | undefined> {
  const store = await getStore();
  return store.getGlobalContext() as Promise<string | undefined>;
}

export async function setGlobalContext(text: string): Promise<void> {
  const store = await getStore();
  await store.setGlobalContext(text);
}

// ──────────────────────────────────────────────
// Reindex
// ──────────────────────────────────────────────

export async function reindex(opts: {
  collection?: string;
  force?: boolean;
}): Promise<{ indexed: number; embedded: number }> {
  const store = await getStore();

  const updateResult = await store.update(
    opts.collection ? { collections: [opts.collection] } : {}
  );

  const embedResult = await store.embed({
    force: opts.force ?? false,
    ...(opts.collection ? { collections: [opts.collection] } : {}),
  });

  return {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    indexed: (updateResult as any)?.indexed ?? 0,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    embedded: (embedResult as any)?.embedded ?? 0,
  };
}

// ──────────────────────────────────────────────
// Document retrieval
// ──────────────────────────────────────────────

export interface DocumentResult {
  path: string;
  title: string;
  body: string;
  /** Fuzzy-match suggestions when the exact path was not found */
  suggestions?: string[];
  found: boolean;
}

export async function getDocument(opts: {
  pathOrDocid: string;
  fromLine?: number;
  maxLines?: number;
}): Promise<DocumentResult> {
  const store = await getStore();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const result = await store.get(opts.pathOrDocid, {
    ...(opts.fromLine !== undefined && { fromLine: opts.fromLine }),
    ...(opts.maxLines !== undefined && { maxLines: opts.maxLines }),
  }) as any;

  if (result && result.found === false) {
    return {
      path: opts.pathOrDocid,
      title: '',
      body: '',
      suggestions: result.suggestions ?? [],
      found: false,
    };
  }

  return {
    path: result?.displayPath ?? result?.file ?? opts.pathOrDocid,
    title: result?.title ?? '',
    body: result?.body ?? '',
    found: true,
  };
}

// ──────────────────────────────────────────────
// Status
// ──────────────────────────────────────────────

export async function getIndexStatus(): Promise<{
  indexedDocuments: number;
  embeddingsUpToDate: boolean;
  collections?: Array<{ name: string; docCount: number }>;
}> {
  const store = await getStore();
  try {
    const [status, collectionList] = await Promise.all([
      store.getStatus(),
      store.listCollections().catch(() => []),
    ]);
    return {
      indexedDocuments: status.documentCount ?? status.indexed ?? 0,
      embeddingsUpToDate: status.embeddingsUpToDate ?? true,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      collections: (collectionList as any[]).map((c) => ({
        name: c.name as string,
        docCount: (c.doc_count ?? c.active_count ?? 0) as number,
      })),
    };
  } catch {
    return { indexedDocuments: 0, embeddingsUpToDate: false };
  }
}
