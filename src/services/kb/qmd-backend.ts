// ABOUTME: QmdBackend — the local knowledge-base backend, delegating to the qmd store integration.
// ABOUTME: Default backend; advertises full capabilities (semantic, rerank, context).

import type {
  KbBackend,
  KbCapabilities,
  KbDocument,
  KbGetOptions,
  KbIngestInput,
  KbReindexResult,
  KbResult,
  KbSearchOptions,
  KbStatus,
} from './backend.js';
import {
  closeStore,
  getDocument,
  getIndexStatus,
  indexTranscript,
  reindex as qmdReindex,
  searchTranscripts,
  searchTranscriptsLex,
} from '../index.js';

export class QmdBackend implements KbBackend {
  readonly name = 'qmd' as const;

  capabilities(): Promise<KbCapabilities> {
    return Promise.resolve({ semantic: true, rerank: true, context: true });
  }

  indexDocument(input: KbIngestInput): Promise<void> {
    // The document is already written into the local collection directory by the capture step;
    // qmd just rescans, embeds, and records channel/video context.
    const { title, channelName, url, dateFolder, slug } = input.metadata;
    return indexTranscript(title, channelName, url, dateFolder, slug);
  }

  searchLex(opts: KbSearchOptions): Promise<KbResult[]> {
    return searchTranscriptsLex({
      query: opts.query,
      limit: opts.limit,
      ...(opts.collection !== undefined && { collection: opts.collection }),
    });
  }

  query(opts: KbSearchOptions): Promise<KbResult[]> {
    return searchTranscripts({
      query: opts.query,
      limit: opts.limit,
      ...(opts.collection !== undefined && { collection: opts.collection }),
      ...(opts.minScore !== undefined && { minScore: opts.minScore }),
      ...(opts.intent !== undefined && { intent: opts.intent }),
      ...(opts.explain !== undefined && { explain: opts.explain }),
      ...(opts.rerank !== undefined && { rerank: opts.rerank }),
    });
  }

  get(opts: KbGetOptions): Promise<KbDocument> {
    return getDocument(opts);
  }

  status(): Promise<KbStatus> {
    return getIndexStatus();
  }

  reindex(opts: { collection?: string; force?: boolean }): Promise<KbReindexResult> {
    return qmdReindex(opts);
  }

  close(): Promise<void> {
    return closeStore();
  }
}
