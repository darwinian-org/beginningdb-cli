import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { createBgdbCli } from '../../../src/bgdb-cli.js';
import { createBgdbTarget, setActiveBgdbTargetName } from '../../../src/services/bgdb/target-store.js';
import { capture } from '../../helpers/capture.js';

let bgdbHome: string;

beforeEach(() => {
  bgdbHome = path.join(tmpdir(), `bgdb-fs-request-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  process.env['BGDB_HOME'] = bgdbHome;
  createBgdbTarget({
    name: 'local',
    baseUrl: 'http://127.0.0.1:18080',
    tenantId: 7,
    token: 'secret-token',
    pathPrefix: '/workspace',
  });
  setActiveBgdbTargetName('local');
});

afterEach(() => {
  delete process.env['BGDB_HOME'];
  vi.restoreAllMocks();
  if (existsSync(bgdbHome)) {
    rmSync(bgdbHome, { recursive: true, force: true });
  }
});

describe('bgdb fs request construction', () => {
  it('constructs stat requests from the active target', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ path: '/workspace/docs/readme.txt', kind: 'file' }), { status: 200 })
    );

    const stdout = capture();
    const exitCode = await createBgdbCli().run(['fs', 'stat', '/docs/readme.txt', '--json'], {
      stdout,
      stderr: capture(),
    });

    expect(exitCode).toBe(0);
    expect(JSON.parse(stdout.toString())).toMatchObject({ path: '/workspace/docs/readme.txt' });
    expect(fetchMock).toHaveBeenCalledWith(
      'http://127.0.0.1:18080/v1/stat/workspace/docs/readme.txt',
      expect.objectContaining({
        method: 'GET',
        headers: expect.any(Headers),
      })
    );
    const headers = fetchMock.mock.calls[0]?.[1]?.headers as Headers;
    expect(headers.get('x-tenant-id')).toBe('7');
    expect(headers.get('authorization')).toBe('Bearer secret-token');
  });

  it('constructs put requests with precondition headers', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('', { status: 201 }));

    const exitCode = await createBgdbCli().run(
      ['fs', 'put', '/docs/readme.txt', '--body', 'hello', '--if-none-match', '*', '--json'],
      { stdout: capture(), stderr: capture() }
    );

    expect(exitCode).toBe(0);
    const request = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(fetchMock.mock.calls[0]?.[0]).toBe('http://127.0.0.1:18080/v1/fs/workspace/docs/readme.txt');
    expect(request.method).toBe('PUT');
    expect(request.body).toBe('hello');
    expect((request.headers as Headers).get('if-none-match')).toBe('*');
  });

  it('refuses destructive rm without --yes before issuing a request', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(null, { status: 204 }));
    const stderr = capture();

    const exitCode = await createBgdbCli().run(['fs', 'rm', '/docs/readme.txt'], {
      stdout: capture(),
      stderr,
    });

    expect(exitCode).toBe(1);
    expect(stderr.toString()).toContain('Refusing to delete without --yes');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('constructs destructive rm requests only when --yes is supplied', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(null, { status: 204 }));

    const exitCode = await createBgdbCli().run(['fs', 'rm', '/docs/readme.txt', '--everywhere', '--yes', '--json'], {
      stdout: capture(),
      stderr: capture(),
    });

    expect(exitCode).toBe(0);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      'http://127.0.0.1:18080/v1/fs/workspace/docs/readme.txt?action=delete_everywhere'
    );
    expect((fetchMock.mock.calls[0]?.[1] as RequestInit).method).toBe('DELETE');
  });

  it('constructs structured search requests with snippets', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({
        results: [{ path: '/workspace/docs/readme.txt', inode_id: 42, mode: 'keyword' }],
        index_freshness: { ready: true, pending_wal_entries: 0 },
      }), { status: 200 })
    );
    const stdout = capture();

    const exitCode = await createBgdbCli().run(
      [
        'search',
        'needle',
        '--mode',
        'keyword',
        '--result-shape',
        'files',
        '--include-snippets',
        '--limit',
        '5',
        '--json',
      ],
      { stdout, stderr: capture() }
    );

    expect(exitCode).toBe(0);
    expect(JSON.parse(stdout.toString())).toMatchObject({ index_freshness: { ready: true } });
    const url = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(url.pathname).toBe('/v1/search');
    expect(url.searchParams.get('q')).toBe('needle');
    expect(url.searchParams.get('mode')).toBe('keyword');
    expect(url.searchParams.get('result_shape')).toBe('files');
    expect(url.searchParams.get('include_snippets')).toBe('true');
    expect(url.searchParams.get('limit')).toBe('5');
    expect(url.searchParams.get('path_prefix')).toBe('/workspace/');
  });
});
