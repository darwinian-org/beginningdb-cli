import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { createCli } from '../../src/cli.js';
import { writeIdeProfiles } from '../../src/services/ide/profile-store.js';
import { writeGatewaySession } from '../../src/services/ide/session-store.js';

let tmpHome: string;

beforeEach(() => {
  tmpHome = path.join(tmpdir(), `bgng-ide-gateway-doctor-${Date.now()}`);
  process.env['BGNG_HOME'] = tmpHome;
});

afterEach(() => {
  delete process.env['BGNG_HOME'];
  vi.restoreAllMocks();
  if (existsSync(tmpHome)) {
    rmSync(tmpHome, { recursive: true, force: true });
  }
});

describe('bgng ide doctor gateway mode', () => {
  it('reports gateway diagnostics for stored gateway profiles', async () => {
    writeIdeProfiles([
      {
        id: 'team-a',
        label: 'Team A',
        mode: 'beginningdb.gateway',
        gatewayUrl: 'http://127.0.0.1:8787',
        filesystemId: 'fs-1',
        pathPrefix: '/',
      },
    ]);
    await writeGatewaySession('team-a', {
      token: 'delegated-token',
      refreshedAt: '2026-04-23T00:00:00.000Z',
    });

    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('ok', { status: 200 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ path: '/', kind: 'dir', size: 0 }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      );

    const stdout = capture();
    const exitCode = await createCli().run(['ide', 'doctor', '--json'], {
      stdout,
      stderr: capture(),
    });

    expect(exitCode).toBe(0);
    const payload = JSON.parse(stdout.toString()) as {
      profiles: Array<{ diagnostics: { kind: string; authStatus: string; stat: { ok: boolean } } }>;
    };
    expect(payload.profiles[0]?.diagnostics.kind).toBe('vfs-gateway');
    expect(payload.profiles[0]?.diagnostics.authStatus).toBe('ok');
    expect(payload.profiles[0]?.diagnostics.stat.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('preserves forbidden gateway errors in doctor diagnostics', async () => {
    writeIdeProfiles([
      {
        id: 'team-a',
        label: 'Team A',
        mode: 'beginningdb.gateway',
        gatewayUrl: 'http://127.0.0.1:8787',
        filesystemId: 'fs-1',
        pathPrefix: '/',
      },
    ]);
    await writeGatewaySession('team-a', {
      token: 'delegated-token',
      refreshedAt: '2026-04-23T00:00:00.000Z',
    });

    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('ok', { status: 200 }))
      .mockResolvedValueOnce(new Response('forbidden', { status: 403 }));

    const stdout = capture();
    const exitCode = await createCli().run(['ide', 'doctor', '--json'], {
      stdout,
      stderr: capture(),
    });

    expect(exitCode).toBe(0);
    const payload = JSON.parse(stdout.toString()) as {
      profiles: Array<{ diagnostics: { authStatus: string; stat: { status: number; error: string } } }>;
    };
    expect(payload.profiles[0]?.diagnostics.authStatus).toBe('forbidden');
    expect(payload.profiles[0]?.diagnostics.stat.status).toBe(403);
    expect(payload.profiles[0]?.diagnostics.stat.error).toContain('forbidden');
  });

  it('uses the source gateway session when probing synced org workspace profiles', async () => {
    writeIdeProfiles([
      {
        id: 'fs-docs',
        label: 'Docs',
        mode: 'beginningdb.gateway',
        gatewayUrl: 'http://127.0.0.1:8787',
        workspaceId: 'fs-docs',
        filesystemId: 'fs-docs',
        pathPrefix: '/',
        gatewayConnectionId: 'staging-gateway',
      },
    ]);
    await writeGatewaySession('staging-gateway', {
      strategy: 'manual-token',
      token: 'source-gateway-token',
      refreshedAt: '2026-07-07T00:00:00.000Z',
    });

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const pathname = input instanceof URL ? input.pathname : new URL(String(input)).pathname;
      if (pathname === '/v1/health') {
        return new Response('ok', { status: 200 });
      }

      const authorization = new Headers(init?.headers).get('authorization');
      if (authorization !== 'Bearer source-gateway-token') {
        return new Response('missing auth', { status: 401 });
      }
      return new Response(JSON.stringify({ path: '/', kind: 'dir', size: 0 }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });

    const stdout = capture();
    const exitCode = await createCli().run(['ide', 'doctor', '--json'], {
      stdout,
      stderr: capture(),
    });

    expect(exitCode).toBe(0);
    const payload = JSON.parse(stdout.toString()) as {
      profiles: Array<{ diagnostics: { authStatus: string; stat: { ok: boolean } } }>;
    };
    expect(payload.profiles[0]?.diagnostics.authStatus).toBe('ok');
    expect(payload.profiles[0]?.diagnostics.stat.ok).toBe(true);
  });
});

function capture() {
  let value = '';
  return {
    write(chunk: string | Uint8Array) {
      value += typeof chunk === 'string' ? chunk : new TextDecoder().decode(chunk);
      return true;
    },
    toString() {
      return value;
    },
  };
}
