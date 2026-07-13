// ABOUTME: KbBackend abstraction — the knowledge-base store/search surface behind the bgng KB commands.
// ABOUTME: Two implementations: QmdBackend (local) and BeginningDbBackend (remote). Capabilities gate semantic search.

import { BgngError } from '../../types.js';

/** Search mode passed through to the backend. Keyword works everywhere; vector/hybrid require semantic capability. */
export type SearchMode = 'keyword' | 'vector' | 'hybrid';

export interface KbCapabilities {
  /** Whether vector/hybrid (semantic) search is available. */
  semantic: boolean;
  /** Whether the backend re-ranks results (LLM). */
  rerank: boolean;
  /** Whether per-path context descriptions travel with results. */
  context: boolean;
}

export interface KbSearchOptions {
  query: string;
  limit: number;
  collection?: string;
  /** Semantic-only knobs; ignored by keyword search. */
  minScore?: number;
  intent?: string;
  explain?: boolean;
  rerank?: boolean;
}

export interface KbResult {
  path: string;
  title: string;
  score: number;
  content: string;
  context?: string;
}

export interface KbStatus {
  indexedDocuments: number;
  embeddingsUpToDate: boolean;
  collections?: Array<{ name: string; docCount: number }>;
}

export interface KbDocument {
  path: string;
  title: string;
  body: string;
  /** Fuzzy-match suggestions when the exact path/docid was not found. */
  suggestions?: string[];
  found: boolean;
}

export interface KbGetOptions {
  pathOrDocid: string;
  fromLine?: number;
  maxLines?: number;
}

export interface KbReindexResult {
  indexed: number;
  embedded: number;
}

export interface KbIngestInput {
  /** Logical KB path for the document relative to the KB namespace, e.g. /transcripts/<date>/<slug>/transcript.md. */
  kbPath: string;
  /** The document content (the transcript.md markdown, frontmatter included). */
  content: string;
  /** Capture metadata used for contextualization and channel mirroring. */
  metadata: {
    title: string;
    channelName: string;
    url: string;
    dateFolder: string;
    slug: string;
  };
  /** When true, add a second placement under /by-channel/<channel>/<slug>.md (same inode). */
  mirrorByChannel?: boolean;
}

/** Thrown when a backend cannot satisfy a requested capability (e.g. semantic search on a keyword-only remote). */
export class KbUnsupported extends BgngError {}

export interface KbBackend {
  readonly name: 'qmd' | 'beginningdb';

  capabilities(): Promise<KbCapabilities>;

  /** Store a captured document and make it searchable. */
  indexDocument(input: KbIngestInput): Promise<void>;

  /** Keyword / lexical search. Available on every backend. */
  searchLex(opts: KbSearchOptions): Promise<KbResult[]>;

  /** Semantic (vector/hybrid) search. Throws KbUnsupported when capabilities().semantic is false. */
  query(opts: KbSearchOptions): Promise<KbResult[]>;

  get(opts: KbGetOptions): Promise<KbDocument>;

  status(): Promise<KbStatus>;

  reindex(opts: { collection?: string; force?: boolean }): Promise<KbReindexResult>;

  close(): Promise<void>;
}
