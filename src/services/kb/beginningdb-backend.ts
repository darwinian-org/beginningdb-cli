// ABOUTME: BeginningDbBackend — the remote knowledge-base backend over a BeginningDB instance.
// ABOUTME: Keyword search today via a shared runSearch(mode); vector/hybrid reuse the same path and light up by capability.

import { BgngError } from '../../types.js';
import { stripFrontmatter } from '../../utils/formatting.js';
import {
  beginningDbRequest,
  type BeginningDbFetchDeps,
  type BeginningDbResponse,
} from '../beginningdb/client.js';
import { resolveBgdbSearchPrefix } from '../bgdb/path.js';
import { resolveBgdbTarget } from '../bgdb/target-resolver.js';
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
  SearchMode,
} from './backend.js';
import { KbUnsupported } from './backend.js';

/** The connection details the backend needs, resolved from a saved bgdb target. */
export interface ResolvedKbTarget {
  baseUrl: string;
  tenantId?: number;
  token?: string;
  pathPrefix: string;
}

export interface BeginningDbBackendOptions {
  /** Name of the `bgdb target` (in ~/.bgdb) this backend connects through. */
  target?: string;
}

export interface BeginningDbBackendDeps {
  /** Resolves the connection target. Defaults to the saved bgdb target store. */
  resolveTarget?: (targetName: string | undefined) => Promise<ResolvedKbTarget>;
  /** Injected fetch for tests. */
  fetchFn?: typeof fetch;
}

const RENDER_CONCURRENCY = 6;
const SNIPPET_CHARS = 600;

export class BeginningDbBackend implements KbBackend {
  readonly name = 'beginningdb' as const;

  private readonly resolveTarget: (targetName: string | undefined) => Promise<ResolvedKbTarget>;
  private readonly fetchDeps: BeginningDbFetchDeps;

  constructor(
    private readonly options: BeginningDbBackendOptions = {},
    deps: BeginningDbBackendDeps = {},
  ) {
    this.resolveTarget =
      deps.resolveTarget ?? ((targetName) => resolveBgdbTarget({ targetName }));
    this.fetchDeps = deps.fetchFn ? { fetchFn: deps.fetchFn } : {};
  }

  private semanticAvailable?: boolean;

  async capabilities(): Promise<KbCapabilities> {
    // A cached runtime probe flips `semantic` true once the server serves vector mode —
    // so enabling embeddings on the server needs no CLI change. `rerank` is a separate client-side capability.
    if (this.semanticAvailable === undefined) {
      this.semanticAvailable = await this.probeSemantic();
    }
    return { semantic: this.semanticAvailable, rerank: false, context: false };
  }

  private async probeSemantic(): Promise<boolean> {
    try {
      const target = await this.resolveTarget(this.options.target);
      const probe = new URL('/v1/search', target.baseUrl);
      probe.searchParams.set('q', '__kb_capability_probe__');
      probe.searchParams.set('mode', 'vector');
      probe.searchParams.set('limit', '1');
      const response = await beginningDbRequest(
        { baseUrl: target.baseUrl, path: `${probe.pathname}${probe.search}`, tenantId: target.tenantId, token: target.token },
        this.fetchDeps,
      );
      // 200 = vector served; 503 = unconfigured; auth/other failures = treat as unavailable.
      return response.ok;
    } catch {
      return false;
    }
  }

  async indexDocument(input: KbIngestInput): Promise<void> {
    const target = await this.resolveTarget(this.options.target);
    const filePath = this.toBackendPath(target, input.kbPath);

    await this.ensureParentDirs(target, filePath);
    const put = await beginningDbRequest(
      {
        baseUrl: target.baseUrl,
        method: 'PUT',
        path: `/v1/fs${filePath}`,
        tenantId: target.tenantId,
        token: target.token,
        headers: { 'content-type': 'text/markdown' },
        body: input.content,
      },
      this.fetchDeps,
    );
    assertStatus(put, [200, 201, 204], `put ${filePath}`);

    if (input.mirrorByChannel) {
      const channelPath = this.toBackendPath(
        target,
        `/by-channel/${sanitizeSegment(input.metadata.channelName)}/${input.metadata.slug}.md`,
      );
      await this.ensureParentDirs(target, channelPath);
      const place = new URL(`/v1/fs${filePath}`, target.baseUrl);
      place.searchParams.set('action', 'place');
      place.searchParams.set('destination', channelPath);
      const response = await beginningDbRequest(
        { baseUrl: target.baseUrl, method: 'POST', path: `${place.pathname}${place.search}`, tenantId: target.tenantId, token: target.token },
        this.fetchDeps,
      );
      assertStatus(response, [200, 201, 204], `place ${filePath}`);
    }
  }

  searchLex(opts: KbSearchOptions): Promise<KbResult[]> {
    return this.runSearch(opts, 'keyword');
  }

  query(opts: KbSearchOptions): Promise<KbResult[]> {
    return this.runSearch(opts, 'hybrid');
  }

  async get(opts: KbGetOptions): Promise<KbDocument> {
    const target = await this.resolveTarget(this.options.target);
    const backendPath = this.toBackendPath(target, opts.pathOrDocid);
    const response = await beginningDbRequest(
      { baseUrl: target.baseUrl, method: 'GET', path: `/v1/fs${backendPath}`, tenantId: target.tenantId, token: target.token },
      this.fetchDeps,
    );
    const display = this.displayPath(target, backendPath);
    if (response.status === 404) {
      return { path: display, title: '', body: '', found: false };
    }
    if (!response.ok) {
      throw new BgngError(`BeginningDB get failed (${response.status}): ${response.text || 'unknown error'}`);
    }
    const fm = parseFrontmatter(response.text);
    const body = sliceLines(stripFrontmatter(response.text), opts.fromLine, opts.maxLines);
    return { path: display, title: fm['title'] ?? '', body, found: true };
  }

  async status(): Promise<KbStatus> {
    const target = await this.resolveTarget(this.options.target);
    const prefix = resolveBgdbSearchPrefix(target.pathPrefix, undefined);
    const listPath = prefix && prefix !== '/' ? `/v1/list${trimTrailingSlash(prefix)}` : '/v1/list';
    const response = await beginningDbRequest(
      { baseUrl: target.baseUrl, path: listPath, tenantId: target.tenantId, token: target.token },
      this.fetchDeps,
    );
    if (!response.ok) {
      throw new BgngError(`BeginningDB status failed (${response.status}): ${response.text || 'unknown error'}`);
    }
    const entries = parseJsonBody<{ entries?: unknown[] }>(response, 'status').entries;
    return {
      indexedDocuments: Array.isArray(entries) ? entries.length : 0,
      embeddingsUpToDate: true,
    };
  }

  reindex(_opts: { collection?: string; force?: boolean }): Promise<KbReindexResult> {
    // The server indexes text on write, so a remote reindex is a no-op.
    return Promise.resolve({ indexed: 0, embedded: 0 });
  }

  close(): Promise<void> {
    return Promise.resolve();
  }

  // ── internals ──────────────────────────────────────────────

  private async runSearch(opts: KbSearchOptions, mode: SearchMode): Promise<KbResult[]> {
    const target = await this.resolveTarget(this.options.target);
    const search = new URL('/v1/search', target.baseUrl);
    search.searchParams.set('q', opts.query);
    search.searchParams.set('mode', mode);
    search.searchParams.set('limit', String(opts.limit));
    const prefix = resolveBgdbSearchPrefix(
      target.pathPrefix,
      opts.collection ? `/${opts.collection}` : undefined,
    );
    if (prefix) {
      search.searchParams.set('path_prefix', prefix);
    }

    const response = await beginningDbRequest(
      { baseUrl: target.baseUrl, path: `${search.pathname}${search.search}`, tenantId: target.tenantId, token: target.token },
      this.fetchDeps,
    );

    if (response.status === 503) {
      throw new KbUnsupported(
        'semantic search is unavailable on this BeginningDB instance — keyword search (`bgng search`) still works',
      );
    }
    if (!response.ok) {
      throw new BgngError(`BeginningDB search failed (${response.status}): ${response.text || 'unknown error'}`);
    }

    const results = parseJsonBody<{ results?: string[] }>(response, 'search').results ?? [];
    return this.renderResults(target, results.slice(0, opts.limit));
  }

  /** Search returns paths only; fetch each body to build a renderable result, bounded and order-preserving. */
  private async renderResults(target: ResolvedKbTarget, paths: string[]): Promise<KbResult[]> {
    if (paths.length === 0) return [];
    const out: KbResult[] = new Array(paths.length);
    let next = 0;
    const worker = async (): Promise<void> => {
      for (;;) {
        const i = next++;
        if (i >= paths.length) return;
        out[i] = await this.renderOne(target, paths[i]!);
      }
    };
    await Promise.all(
      Array.from({ length: Math.min(RENDER_CONCURRENCY, paths.length) }, () => worker()),
    );
    return out;
  }

  private async renderOne(target: ResolvedKbTarget, backendPath: string): Promise<KbResult> {
    const display = this.displayPath(target, backendPath);
    const response = await beginningDbRequest(
      { baseUrl: target.baseUrl, method: 'GET', path: `/v1/fs${backendPath}`, tenantId: target.tenantId, token: target.token },
      this.fetchDeps,
    );
    if (!response.ok) {
      return { path: display, title: display, score: 0, content: '' };
    }
    const fm = parseFrontmatter(response.text);
    const body = stripFrontmatter(response.text);
    return {
      path: display,
      title: fm['title'] ?? display,
      score: 0, // BeginningDB's /v1/search discards ranking scores; results carry no score.
      content: body.slice(0, SNIPPET_CHARS),
    };
  }

  /** MKCOL each ancestor directory of a backend file path, parent-before-child, tolerating "already exists". */
  private async ensureParentDirs(target: ResolvedKbTarget, backendFilePath: string): Promise<void> {
    const prefix = target.pathPrefix && target.pathPrefix !== '/' ? target.pathPrefix : '';
    const rel = prefix && backendFilePath.startsWith(prefix) ? backendFilePath.slice(prefix.length) : backendFilePath;
    const segments = rel.split('/').filter(Boolean);
    segments.pop(); // drop the filename
    let cur = prefix;
    for (const segment of segments) {
      cur += `/${segment}`;
      const response = await beginningDbRequest(
        { baseUrl: target.baseUrl, method: 'MKCOL', path: `/v1/fs${cur}`, tenantId: target.tenantId, token: target.token },
        this.fetchDeps,
      );
      // 201 created, 409 already exists — both fine.
      if (response.status !== 201 && response.status !== 409) {
        throw new BgngError(`BeginningDB mkdir failed (${response.status}) for ${cur}: ${response.text || 'unknown error'}`);
      }
    }
  }

  /** Resolve a user-supplied path to an absolute backend path under the target prefix. */
  private toBackendPath(target: ResolvedKbTarget, userPath: string): string {
    const normalized = userPath.startsWith('/') ? userPath : `/${userPath}`;
    const prefix = target.pathPrefix;
    if (!prefix || prefix === '/') return normalized;
    if (normalized === prefix || normalized.startsWith(`${prefix}/`)) return normalized;
    return `${prefix}${normalized}`;
  }

  private displayPath(target: ResolvedKbTarget, backendPath: string): string {
    const prefix = target.pathPrefix;
    if (prefix && prefix !== '/' && (backendPath === prefix || backendPath.startsWith(`${prefix}/`))) {
      return backendPath.slice(prefix.length) || '/';
    }
    return backendPath;
  }
}

/** Parse a simple `key: value` YAML frontmatter block into a flat map. Quoted values are unquoted. */
export function parseFrontmatter(text: string): Record<string, string> {
  const match = text.match(/^---\n([\s\S]*?)\n---/);
  if (!match) return {};
  const out: Record<string, string> = {};
  for (const line of match[1]!.split('\n')) {
    const m = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!m) continue;
    let value = m[2]!.trim();
    if (value.startsWith('"') && value.endsWith('"')) {
      value = value.slice(1, -1).replace(/\\"/g, '"');
    }
    out[m[1]!] = value;
  }
  return out;
}

function sliceLines(body: string, fromLine?: number, maxLines?: number): string {
  if (fromLine === undefined && maxLines === undefined) return body;
  const lines = body.split('\n');
  const start = fromLine !== undefined ? Math.max(0, fromLine - 1) : 0;
  const end = maxLines !== undefined ? start + maxLines : lines.length;
  return lines.slice(start, end).join('\n');
}

function trimTrailingSlash(value: string): string {
  return value.endsWith('/') ? value.slice(0, -1) : value;
}

/** Turn a free-form name (e.g. a channel) into a safe single path segment. */
function sanitizeSegment(value: string): string {
  return value.trim().replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '') || 'unknown';
}

function assertStatus(response: BeginningDbResponse, statuses: number[], operation: string): void {
  if (!statuses.includes(response.status)) {
    throw new BgngError(`BeginningDB ${operation} failed (${response.status}): ${response.text || 'unknown error'}`);
  }
}

/** Parse a JSON response body after the status has already been checked, with a clear error on malformed JSON. */
function parseJsonBody<T>(response: BeginningDbResponse, operation: string): T {
  if (!response.text) return {} as T;
  try {
    return JSON.parse(response.text) as T;
  } catch (error) {
    throw new BgngError(`BeginningDB returned malformed JSON for ${operation} (${response.status}): ${String(error)}`);
  }
}
