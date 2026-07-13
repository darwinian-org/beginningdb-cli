// Shared type definitions

// ──────────────────────────────────────────────
// Error classes
// ──────────────────────────────────────────────

export class BgngError extends Error {
  constructor(message: string, public exitCode: number = 1) {
    super(message);
    this.name = 'BgngError';
  }
}

export class ConfigError extends BgngError {
  constructor(message: string) {
    super(message, 1);
    this.name = 'ConfigError';
  }
}

export class ApiError extends BgngError {
  constructor(public status: number, message: string) {
    super(`SupaData API error (${status}): ${message}`, 1);
    this.name = 'ApiError';
  }
}

export class VideoNotFoundError extends ApiError {
  constructor(url: string) {
    super(404, `Video not found or is private: ${url}`);
    this.name = 'VideoNotFoundError';
  }
}

// ──────────────────────────────────────────────
// SupaData API types
// ──────────────────────────────────────────────

export interface TranscriptChunk {
  text: string;
  offset: number;   // milliseconds
  duration: number; // milliseconds
  lang: string;
}

export interface TranscriptResponse {
  content: TranscriptChunk[];
  lang: string;
  availableLangs: string[];
}

export interface TranscriptTextResponse {
  content: string;
  lang: string;
  availableLangs: string[];
}

export interface TranscriptJobResponse {
  jobId: string;
  status: 'processing';
}

export interface VideoMetadata {
  title: string;
  description: string;
  duration: number;     // seconds
  viewCount: number;
  channelName: string;
  channelId: string;
  publishDate: string;
  thumbnailUrl: string;
  tags: string[];
}

// ──────────────────────────────────────────────
// Local storage types
// ──────────────────────────────────────────────

export interface TranscriptMeta {
  videoId: string;
  url: string;
  title: string;
  channel: string;
  duration: number;         // seconds
  lang: string;
  availableLangs: string[];
  processedAt: string;      // ISO 8601
  transcriptChunks: number;
  slug: string;
  folderPath: string;       // relative to ~/.bgng/transcripts/
}

// ──────────────────────────────────────────────
// Config types
// ──────────────────────────────────────────────

export interface CollectionConfig {
  path: string;
  pattern?: string;
  includeByDefault?: boolean;
}

export interface BgngConfig {
  version: 2;
  apiKey: string;
  transcriptLang: string;
  transcriptMode: 'native' | 'auto' | 'generate';
  collections: Record<string, CollectionConfig>;
  s3Adapter?: {
    adapterUrl?: string;
    adminToken?: string;
  };
  /** Selects which knowledge-base backend the search/query/get surface uses. Defaults to qmd (local). */
  kb?: {
    backend: 'qmd' | 'beginningdb';
    /** Name of the `bgdb target` (in ~/.bgdb) the beginningdb backend connects through. */
    target?: string;
  };
}

/** Shape of a v1 config file, kept for migration only. */
export interface BgngConfigV1 {
  version: 1;
  apiKey: string;
  transcriptLang: string;
  transcriptMode: 'native' | 'auto' | 'generate';
  qmdCollectionName: string;
}
