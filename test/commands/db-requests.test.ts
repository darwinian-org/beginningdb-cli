import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCli } from '../../src/cli.js';
import { capture } from '../helpers/capture.js';

describe('bgng db request construction', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('constructs structured direct search requests with snippets', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({
        results: [{ path: '/.bgdb-vfs/filesystems/fs-1/docs/readme.txt', inode_id: 42 }],
        index_freshness: { ready: true },
      }), { status: 200 })
    );
    const stdout = capture();

    const exitCode = await createCli().run(
      [
        'db',
        'search',
        'needle',
        '--base-url',
        'http://127.0.0.1:18080',
        '--tenant-id',
        '7',
        '--token',
        'secret-token',
        '--filesystem-id',
        'fs-1',
        '--mode',
        'keyword',
        '--result-shape',
        'files',
        '--include-snippets',
        '--json',
      ],
      { stdout, stderr: capture() }
    );

    expect(exitCode).toBe(0);
    expect(JSON.parse(stdout.toString())).toMatchObject({ index_freshness: { ready: true } });
    const url = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(url.pathname).toBe('/v1/search');
    expect(url.searchParams.get('q')).toBe('needle');
    expect(url.searchParams.get('path_prefix')).toBe('/.bgdb-vfs/filesystems/fs-1/');
    expect(url.searchParams.get('mode')).toBe('keyword');
    expect(url.searchParams.get('result_shape')).toBe('files');
    expect(url.searchParams.get('include_snippets')).toBe('true');
    const headers = fetchMock.mock.calls[0]?.[1]?.headers as Headers;
    expect(headers.get('x-tenant-id')).toBe('7');
    expect(headers.get('authorization')).toBe('Bearer secret-token');
  });
});
