// ABOUTME: Unit tests for the remote BeginningDB KB backend — keyword search + render-by-fetch + capability gating.
// ABOUTME: Injects fetchFn and a fixed target so no disk/network is touched.

import { describe, it, expect } from 'vitest';
import { BeginningDbBackend } from '../../../src/services/kb/beginningdb-backend.js';
import { KbUnsupported } from '../../../src/services/kb/backend.js';
import type { ResolvedKbTarget } from '../../../src/services/kb/beginningdb-backend.js';

const TARGET: ResolvedKbTarget = {
  baseUrl: 'https://db.example',
  tenantId: 1,
  token: 'tok',
  pathPrefix: '/.bgdb-vfs/filesystems/kb',
};

function backend(handler: (url: string, init?: RequestInit) => Response) {
  const calls: string[] = [];
  const fetchFn = (async (url: string | URL, init?: RequestInit) => {
    calls.push(String(url));
    return handler(String(url), init);
  }) as unknown as typeof fetch;
  const be = new BeginningDbBackend({ target: 'kb-staging' }, {
    resolveTarget: async () => TARGET,
    fetchFn,
  });
  return { be, calls };
}

const doc = (title: string, channel: string, body: string) =>
  `---\ntitle: "${title}"\nurl: https://youtu.be/x\nchannel: ${channel}\ndate: 2026-01-01\n---\n\n# ${title}\n\n${body}`;

describe('BeginningDbBackend.searchLex', () => {
  it('issues a keyword search scoped to the collection prefix and renders results from fetched bodies', async () => {
    const { be, calls } = backend((url) => {
      if (url.includes('/v1/search')) {
        return new Response(JSON.stringify({ results: ['/.bgdb-vfs/filesystems/kb/transcripts/a.md'] }), { status: 200 });
      }
      if (url.includes('/v1/fs')) {
        return new Response(doc('Rust Ownership', 'ThePrimeagen', 'borrow checker explained'), { status: 200 });
      }
      return new Response('nope', { status: 404 });
    });

    const results = await be.searchLex({ query: 'ownership', limit: 10, collection: 'transcripts' });

    const searchCall = calls.find((c) => c.includes('/v1/search'))!;
    expect(searchCall).toContain('mode=keyword');
    expect(searchCall).toContain('q=ownership');
    expect(searchCall).toContain('path_prefix=');
    expect(decodeURIComponent(searchCall)).toContain('/.bgdb-vfs/filesystems/kb/transcripts');

    expect(results).toHaveLength(1);
    expect(results[0].title).toBe('Rust Ownership');
    expect(results[0].path).toBe('/transcripts/a.md'); // prefix stripped for display
    expect(results[0].content).toContain('borrow checker');
    expect(results[0].score).toBe(0); // engine discards scores
  });

  it('returns an empty array for an empty result set without fetching bodies', async () => {
    const { be, calls } = backend((url) => {
      if (url.includes('/v1/search')) return new Response(JSON.stringify({ results: [] }), { status: 200 });
      return new Response('should not fetch', { status: 200 });
    });
    const results = await be.searchLex({ query: 'nothing', limit: 5 });
    expect(results).toEqual([]);
    expect(calls.some((c) => c.includes('/v1/fs'))).toBe(false);
  });

  it('caps rendered results at the requested limit', async () => {
    const paths = Array.from({ length: 8 }, (_, i) => `/.bgdb-vfs/filesystems/kb/t/${i}.md`);
    const { be } = backend((url) => {
      if (url.includes('/v1/search')) return new Response(JSON.stringify({ results: paths }), { status: 200 });
      return new Response(doc('T', 'C', 'body'), { status: 200 });
    });
    const results = await be.searchLex({ query: 'x', limit: 3 });
    expect(results).toHaveLength(3);
  });

  it('throws on a non-success search response', async () => {
    const { be } = backend(() => new Response('boom', { status: 500 }));
    await expect(be.searchLex({ query: 'x', limit: 5 })).rejects.toThrow(/500/);
  });
});

describe('BeginningDbBackend.query (semantic)', () => {
  it('maps a 503 from the search endpoint to KbUnsupported', async () => {
    const { be } = backend((url) => {
      if (url.includes('/v1/search')) {
        return new Response(JSON.stringify({ code: 'service_unavailable', message: 'vector search unavailable' }), { status: 503 });
      }
      return new Response('x', { status: 200 });
    });
    await expect(be.query({ query: 'x', limit: 5 })).rejects.toBeInstanceOf(KbUnsupported);
  });

  it('issues a hybrid-mode search when reachable', async () => {
    const { be, calls } = backend((url) => {
      if (url.includes('/v1/search')) return new Response(JSON.stringify({ results: [] }), { status: 200 });
      return new Response('x', { status: 200 });
    });
    await be.query({ query: 'x', limit: 5 });
    expect(calls.find((c) => c.includes('/v1/search'))).toContain('mode=hybrid');
  });
});

interface RecordedCall {
  method: string;
  url: string;
  body?: string;
}

function recordingBackend(handler: (call: RecordedCall) => Response) {
  const calls: RecordedCall[] = [];
  const fetchFn = (async (url: string | URL, init?: RequestInit) => {
    const call: RecordedCall = {
      method: init?.method ?? 'GET',
      url: String(url),
      body: typeof init?.body === 'string' ? init.body : undefined,
    };
    calls.push(call);
    return handler(call);
  }) as unknown as typeof fetch;
  const be = new BeginningDbBackend({ target: 'kb-staging' }, { resolveTarget: async () => TARGET, fetchFn });
  return { be, calls };
}

describe('BeginningDbBackend.indexDocument', () => {
  it('creates ancestor directories then PUTs the document under the KB prefix', async () => {
    const { be, calls } = recordingBackend((call) => {
      if (call.method === 'MKCOL') return new Response('', { status: 201 });
      if (call.method === 'PUT') return new Response('', { status: 201 });
      return new Response('', { status: 200 });
    });

    await be.indexDocument({
      kbPath: '/transcripts/2026-01-01/rust-ownership-abc123/transcript.md',
      content: '---\ntitle: "Rust"\n---\n\n# Rust\n\nbody',
      metadata: { title: 'Rust', channelName: 'ThePrimeagen', url: 'https://youtu.be/x', dateFolder: '2026-01-01', slug: 'rust-ownership-abc123' },
    });

    const mkcols = calls.filter((c) => c.method === 'MKCOL').map((c) => decodeURIComponent(c.url));
    // ancestors of the file, each under the prefix, parent-before-child
    expect(mkcols.some((u) => u.endsWith('/.bgdb-vfs/filesystems/kb/transcripts'))).toBe(true);
    expect(mkcols.some((u) => u.endsWith('/transcripts/2026-01-01'))).toBe(true);
    expect(mkcols.some((u) => u.endsWith('/transcripts/2026-01-01/rust-ownership-abc123'))).toBe(true);

    const put = calls.find((c) => c.method === 'PUT')!;
    expect(decodeURIComponent(put.url)).toContain('/v1/fs/.bgdb-vfs/filesystems/kb/transcripts/2026-01-01/rust-ownership-abc123/transcript.md');
    expect(put.body).toContain('# Rust');
  });

  it('tolerates 409 (already exists) on directory creation', async () => {
    const { be } = recordingBackend((call) => {
      if (call.method === 'MKCOL') return new Response('', { status: 409 });
      if (call.method === 'PUT') return new Response('', { status: 200 });
      return new Response('', { status: 200 });
    });
    await expect(
      be.indexDocument({
        kbPath: '/transcripts/d/s/transcript.md',
        content: 'x',
        metadata: { title: 'T', channelName: 'C', url: 'u', dateFolder: 'd', slug: 's' },
      }),
    ).resolves.toBeUndefined();
  });

  it('adds a by-channel placement when mirrorByChannel is set', async () => {
    const { be, calls } = recordingBackend((call) => {
      if (call.method === 'MKCOL') return new Response('', { status: 201 });
      if (call.method === 'PUT') return new Response('', { status: 201 });
      if (call.method === 'POST') return new Response('', { status: 201 });
      return new Response('', { status: 200 });
    });
    await be.indexDocument({
      kbPath: '/transcripts/d/s/transcript.md',
      content: 'x',
      metadata: { title: 'T', channelName: 'The Primeagen', url: 'u', dateFolder: 'd', slug: 's' },
      mirrorByChannel: true,
    });
    const place = calls.find((c) => c.method === 'POST' && c.url.includes('action=place'));
    expect(place).toBeDefined();
    expect(decodeURIComponent(place!.url)).toContain('destination=/.bgdb-vfs/filesystems/kb/by-channel/');
  });

  it('throws on a failed PUT', async () => {
    const { be } = recordingBackend((call) => {
      if (call.method === 'MKCOL') return new Response('', { status: 201 });
      if (call.method === 'PUT') return new Response('denied', { status: 403 });
      return new Response('', { status: 200 });
    });
    await expect(
      be.indexDocument({ kbPath: '/t/x.md', content: 'x', metadata: { title: 'T', channelName: 'C', url: 'u', dateFolder: 'd', slug: 's' } }),
    ).rejects.toThrow(/403/);
  });
});

describe('BeginningDbBackend.get', () => {
  it('returns the document with title from frontmatter', async () => {
    const { be } = backend((url) => {
      if (url.includes('/v1/fs')) return new Response(doc('My Talk', 'Chan', 'the body'), { status: 200 });
      return new Response('x', { status: 200 });
    });
    const result = await be.get({ pathOrDocid: '/transcripts/a.md' });
    expect(result.found).toBe(true);
    expect(result.title).toBe('My Talk');
    expect(result.body).toContain('the body');
    expect(result.path).toBe('/transcripts/a.md');
  });

  it('reports not found on a 404', async () => {
    const { be } = backend(() => new Response('missing', { status: 404 }));
    const result = await be.get({ pathOrDocid: '/transcripts/missing.md' });
    expect(result.found).toBe(false);
  });
});

describe('BeginningDbBackend.status', () => {
  it('counts entries from the list endpoint', async () => {
    const { be } = backend((url) => {
      if (url.includes('/v1/list')) return new Response(JSON.stringify({ entries: [{ name: 'a' }, { name: 'b' }] }), { status: 200 });
      return new Response('x', { status: 200 });
    });
    const status = await be.status();
    expect(status.indexedDocuments).toBe(2);
  });
});

describe('BeginningDbBackend.capabilities (probe)', () => {
  it('reports semantic:false when the vector probe returns 503', async () => {
    const { be } = backend((url) =>
      url.includes('mode=vector')
        ? new Response(JSON.stringify({ code: 'service_unavailable' }), { status: 503 })
        : new Response(JSON.stringify({ results: [] }), { status: 200 }),
    );
    expect((await be.capabilities()).semantic).toBe(false);
  });

  it('reports semantic:true when the vector probe succeeds', async () => {
    const { be } = backend(() => new Response(JSON.stringify({ results: [] }), { status: 200 }));
    expect((await be.capabilities()).semantic).toBe(true);
  });

  it('caches the probe across repeated capabilities calls', async () => {
    const { be, calls } = backend(() => new Response(JSON.stringify({ results: [] }), { status: 200 }));
    await be.capabilities();
    await be.capabilities();
    expect(calls.filter((c) => c.includes('/v1/search')).length).toBe(1);
  });
});
