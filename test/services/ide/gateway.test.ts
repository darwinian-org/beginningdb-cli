import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { writeGatewaySession } from '../../../src/services/ide/session-store.js';
import {
  assertSuccessfulGatewayProbe,
  probeGatewayProfile,
  resolveGatewayRuntimeAuth
} from '../../../src/services/ide/gateway.js';

let tmpHome: string;

beforeEach(() => {
  tmpHome = path.join(tmpdir(), `bgng-ide-gateway-${Date.now()}`);
  process.env['BGNG_HOME'] = tmpHome;
});

afterEach(() => {
  delete process.env['BGNG_HOME'];
  if (existsSync(tmpHome)) {
    rmSync(tmpHome, { recursive: true, force: true });
  }
});

describe('resolveGatewayRuntimeAuth', () => {
  it('resolves gateway-token auth from the stored manual gateway session', async () => {
    await writeGatewaySession('team-a', {
      strategy: 'manual-token',
      token: 'delegated-token',
      refreshedAt: '2026-04-23T00:00:00.000Z',
    });

    await expect(resolveGatewayRuntimeAuth('team-a')).resolves.toEqual({
      kind: 'gateway-token',
      token: 'delegated-token',
    });
  });

  it('fails clearly when no gateway session is configured', async () => {
    await expect(resolveGatewayRuntimeAuth('team-a')).rejects.toThrow(/gateway/i);
  });
});

describe('probeGatewayProfile', () => {
  it('classifies missing auth when stat returns 401', async () => {
    const responses = [
      new Response('ok', { status: 200 }),
      new Response('missing auth', { status: 401 }),
    ];

    const result = await probeGatewayProfile(
      {
        id: 'team-a',
        label: 'Team A',
        mode: 'beginningdb.gateway',
        gatewayUrl: 'http://127.0.0.1:8787',
        filesystemId: 'fs-1',
        pathPrefix: '/',
      },
      {},
      { fetchFn: async () => responses.shift() as Response }
    );

    expect(result.health.ok).toBe(true);
    expect(result.authStatus).toBe('missing');
    expect(result.stat.status).toBe(401);
  });

  it('does not fall back to legacy paths when storage stat returns a storage-domain not-found', async () => {
    const calls: string[] = [];
    const result = await probeGatewayProfile(
      {
        id: 'team-a',
        label: 'Team A',
        mode: 'beginningdb.gateway',
        gatewayUrl: 'http://127.0.0.1:8787',
        workspaceId: 'fs-1',
        filesystemId: 'fs-1',
        pathPrefix: '/',
      },
      { token: 'delegated-token' },
      {
        fetchFn: async (input) => {
          const pathname = input instanceof URL ? input.pathname : new URL(String(input)).pathname;
          calls.push(pathname);
          if (pathname === '/v1/health') {
            return new Response('ok', { status: 200 });
          }
          if (pathname === '/v1/storage/stat') {
            return new Response(
              JSON.stringify({
                error: 'not-found',
                message: 'stat target not found',
                failureClass: 'storage',
              }),
              { status: 404 }
            );
          }
          return new Response('legacy rejected token', { status: 401 });
        },
      }
    );

    expect(calls).toEqual(['/v1/health', '/v1/storage/stat']);
    expect(result.authStatus).toBe('unknown');
    expect(result.stat.status).toBe(404);
    expect(result.stat.error).toContain('stat target not found');
  });

  it('falls back to legacy paths stat when the canonical storage route is missing', async () => {
    const calls: string[] = [];
    const result = await probeGatewayProfile(
      {
        id: 'team-a',
        label: 'Team A',
        mode: 'beginningdb.gateway',
        gatewayUrl: 'http://127.0.0.1:8787',
        workspaceId: 'fs-1',
        filesystemId: 'fs-1',
        pathPrefix: '/',
      },
      { token: 'delegated-token' },
      {
        fetchFn: async (input) => {
          const pathname = input instanceof URL ? input.pathname : new URL(String(input)).pathname;
          calls.push(pathname);
          if (pathname === '/v1/health') {
            return new Response('ok', { status: 200 });
          }
          if (pathname === '/v1/storage/stat') {
            return new Response('route missing', { status: 404 });
          }
          return new Response(JSON.stringify({ path: '/', kind: 'dir', size: 0 }), { status: 200 });
        },
      }
    );

    expect(calls).toEqual(['/v1/health', '/v1/storage/stat', '/v1/paths/stat']);
    expect(result.authStatus).toBe('ok');
    expect(result.stat.ok).toBe(true);
  });

  it('throws a clear error when the gateway probe is forbidden', () => {
    expect(() =>
      assertSuccessfulGatewayProbe({
        kind: 'vfs-gateway',
        gatewayUrl: 'http://127.0.0.1:8787',
        filesystemId: 'fs-1',
        tokenPresent: true,
        verifiedAt: new Date().toISOString(),
        health: { ok: true, status: 200 },
        stat: { ok: false, status: 403, error: 'forbidden' },
        authStatus: 'forbidden',
      })
    ).toThrow(/denied/i);
  });

  it('classifies unreachable gateway health failures distinctly', async () => {
    const result = await probeGatewayProfile(
      {
        id: 'team-a',
        label: 'Team A',
        mode: 'beginningdb.gateway',
        gatewayUrl: 'http://127.0.0.1:8787',
        filesystemId: 'fs-1',
        pathPrefix: '/',
      },
      {},
      {
        fetchFn: async () => {
          throw new Error('connect ECONNREFUSED');
        },
      }
    );

    expect(result.health.ok).toBe(false);
    expect(result.authStatus).toBe('unreachable');
  });

  it('marks malformed successful stat payloads as unknown failures', async () => {
    const responses = [
      new Response('ok', { status: 200 }),
      new Response('{"bad":true}', { status: 200 }),
    ];

    const result = await probeGatewayProfile(
      {
        id: 'team-a',
        label: 'Team A',
        mode: 'beginningdb.gateway',
        gatewayUrl: 'http://127.0.0.1:8787',
        filesystemId: 'fs-1',
        pathPrefix: '/',
      },
      { token: 'delegated-token' },
      { fetchFn: async () => responses.shift() as Response }
    );

    expect(result.stat.ok).toBe(false);
    expect(result.stat.error).toMatch(/malformed stat payload/i);
    expect(result.authStatus).toBe('unknown');
  });
});
