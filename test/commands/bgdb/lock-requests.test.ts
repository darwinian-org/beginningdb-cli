import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { createBgdbCli } from '../../../src/bgdb-cli.js';
import { createBgdbTarget, setActiveBgdbTargetName } from '../../../src/services/bgdb/target-store.js';
import { capture } from '../../helpers/capture.js';

let bgdbHome: string;

beforeEach(() => {
  bgdbHome = path.join(tmpdir(), `bgdb-lock-request-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  process.env['BGDB_HOME'] = bgdbHome;
  createBgdbTarget({
    name: 'local',
    baseUrl: 'http://127.0.0.1:18080',
    tenantId: 7,
    token: 'secret-token',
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

describe('bgdb lock request construction', () => {
  it('constructs lock acquire requests', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({
        status: 'acquired',
        lock: { fencing_token: 1, session_id: 'desktop:a' },
      }), { status: 200 })
    );
    const stdout = capture();

    expect(
      await createBgdbCli().run(
        ['lock', 'acquire', 'path:/docs/readme.txt', '--session', 'desktop:a', '--ttl-ms', '30000', '--json'],
        { stdout, stderr: capture() }
      )
    ).toBe(0);

    expect(JSON.parse(stdout.toString())).toMatchObject({ status: 'acquired' });
    expect(fetchMock.mock.calls[0]?.[0]).toBe('http://127.0.0.1:18080/v1/locks/acquire');
    expect((fetchMock.mock.calls[0]?.[1] as RequestInit).method).toBe('POST');
    expect(JSON.parse(String((fetchMock.mock.calls[0]?.[1] as RequestInit).body))).toEqual({
      resource: 'path:/docs/readme.txt',
      session_id: 'desktop:a',
      ttl_ms: 30000,
    });
  });

  it('constructs lock status requests', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ status: 'locked' }), { status: 200 })
    );

    expect(
      await createBgdbCli().run(['lock', 'status', 'path:/docs/readme.txt', '--json'], {
        stdout: capture(),
        stderr: capture(),
      })
    ).toBe(0);

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      'http://127.0.0.1:18080/v1/locks/status?resource=path%3A%2Fdocs%2Freadme.txt'
    );
    expect((fetchMock.mock.calls[0]?.[1] as RequestInit).method).toBe('GET');
  });

  it('constructs lock renew requests', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ status: 'renewed' }), { status: 200 })
    );

    expect(
      await createBgdbCli().run(
        [
          'lock',
          'renew',
          'path:/docs/readme.txt',
          '--session',
          'desktop:a',
          '--fencing-token',
          '1',
          '--ttl-ms',
          '30000',
          '--json',
        ],
        { stdout: capture(), stderr: capture() }
      )
    ).toBe(0);

    expect(fetchMock.mock.calls[0]?.[0]).toBe('http://127.0.0.1:18080/v1/locks/renew');
    expect(JSON.parse(String((fetchMock.mock.calls[0]?.[1] as RequestInit).body))).toEqual({
      resource: 'path:/docs/readme.txt',
      session_id: 'desktop:a',
      fencing_token: 1,
      ttl_ms: 30000,
    });
  });

  it('requires confirmation before lock release', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('{}', { status: 200 }));
    const stderr = capture();

    expect(
      await createBgdbCli().run(
        ['lock', 'release', 'path:/docs/readme.txt', '--session', 'desktop:a', '--fencing-token', '1'],
        { stdout: capture(), stderr }
      )
    ).toBe(1);

    expect(stderr.toString()).toContain('Refusing to release lock without --yes');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('constructs lock release requests after confirmation', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ status: 'released' }), { status: 200 })
    );

    expect(
      await createBgdbCli().run(
        ['lock', 'release', 'path:/docs/readme.txt', '--session', 'desktop:a', '--fencing-token', '1', '--yes', '--json'],
        { stdout: capture(), stderr: capture() }
      )
    ).toBe(0);

    expect(fetchMock.mock.calls[0]?.[0]).toBe('http://127.0.0.1:18080/v1/locks/release');
    expect(JSON.parse(String((fetchMock.mock.calls[0]?.[1] as RequestInit).body))).toEqual({
      resource: 'path:/docs/readme.txt',
      session_id: 'desktop:a',
      fencing_token: 1,
    });
  });
});
