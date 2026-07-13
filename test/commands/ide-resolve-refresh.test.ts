import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { createCli } from '../../src/cli.js';
import { writeIdeProfiles } from '../../src/services/ide/profile-store.js';
import { writeDirectToken } from '../../src/services/ide/secret-store.js';
import { writeGatewaySession } from '../../src/services/ide/session-store.js';

let tmpHome: string;

beforeEach(async () => {
  tmpHome = path.join(tmpdir(), `bgng-ide-resolve-${Date.now()}`);
  process.env['BGNG_HOME'] = tmpHome;
  writeIdeProfiles([
    {
      id: 'local',
      label: 'Local',
      mode: 'beginningdb.direct',
      baseUrl: 'http://127.0.0.1:18080',
      tenantId: 1,
      workspaceId: 'ide-smoke',
      filesystemId: 'ide-smoke',
      pathPrefix: '/.bgdb-vfs/filesystems/ide-smoke',
    },
  ]);
  await writeDirectToken('local', 'secret-token');
});

afterEach(() => {
  delete process.env['BGNG_HOME'];
  vi.unstubAllGlobals();
  if (existsSync(tmpHome)) {
    rmSync(tmpHome, { recursive: true, force: true });
  }
});

describe('bgng ide profiles resolve', () => {
  it('returns the resolved runtime profile with auth payload', async () => {
    const stdout = capture();
    const exitCode = await createCli().run(['ide', 'profiles', 'resolve', 'local', '--json'], {
      stdout,
      stderr: capture(),
    });

    expect(exitCode).toBe(0);
    expect(JSON.parse(stdout.toString())).toEqual({
      id: 'local',
      label: 'Local',
      mode: 'beginningdb.direct',
      baseUrl: 'http://127.0.0.1:18080',
      tenantId: 1,
      workspaceId: 'ide-smoke',
      filesystemId: 'ide-smoke',
      pathPrefix: '/.bgdb-vfs/filesystems/ide-smoke',
      auth: {
        kind: 'bearer',
        token: 'secret-token',
      },
    });
  });

  it('lists full profile records for extension consumers', async () => {
    writeIdeProfiles([
      {
        id: 'local',
        label: 'Local',
        mode: 'beginningdb.direct',
        baseUrl: 'http://127.0.0.1:18080',
        tenantId: 1,
        workspaceId: 'ide-smoke',
        filesystemId: 'ide-smoke',
        pathPrefix: '/.bgdb-vfs/filesystems/ide-smoke',
      },
      {
        id: 'team-a',
        label: 'Team A',
        mode: 'beginningdb.gateway',
        gatewayUrl: 'http://127.0.0.1:8787',
        workspaceId: 'fs-1',
        filesystemId: 'fs-1',
        pathPrefix: '/',
      },
    ]);

    const stdout = capture();
    const exitCode = await createCli().run(['ide', 'profiles', 'list', '--json'], {
      stdout,
      stderr: capture(),
    });

    expect(exitCode).toBe(0);
    expect(JSON.parse(stdout.toString())).toEqual({
      profiles: [
        {
          id: 'local',
          label: 'Local',
          mode: 'beginningdb.direct',
          baseUrl: 'http://127.0.0.1:18080',
          tenantId: 1,
          workspaceId: 'ide-smoke',
          filesystemId: 'ide-smoke',
          pathPrefix: '/.bgdb-vfs/filesystems/ide-smoke',
        },
        {
          id: 'team-a',
          label: 'Team A',
          mode: 'beginningdb.gateway',
          gatewayUrl: 'http://127.0.0.1:8787',
          workspaceId: 'fs-1',
          filesystemId: 'fs-1',
          pathPrefix: '/',
        },
      ],
    });
  });
});

describe('bgng ide auth refresh', () => {
  it('returns the same resolved runtime shape for direct-mode auth', async () => {
    const stdout = capture();
    const exitCode = await createCli().run(['ide', 'auth', 'refresh', 'local', '--json'], {
      stdout,
      stderr: capture(),
    });

    expect(exitCode).toBe(0);
    expect(JSON.parse(stdout.toString())).toEqual({
      id: 'local',
      label: 'Local',
      mode: 'beginningdb.direct',
      baseUrl: 'http://127.0.0.1:18080',
      tenantId: 1,
      workspaceId: 'ide-smoke',
      filesystemId: 'ide-smoke',
      pathPrefix: '/.bgdb-vfs/filesystems/ide-smoke',
      auth: {
        kind: 'bearer',
        token: 'secret-token',
      },
    });
  });

  it('returns the resolved runtime shape for gateway auth', async () => {
    writeIdeProfiles([
      {
        id: 'team-a',
        label: 'Team A',
        mode: 'beginningdb.gateway',
        gatewayUrl: 'http://127.0.0.1:8787',
        workspaceId: 'fs-1',
        filesystemId: 'fs-1',
        pathPrefix: '/',
      },
    ]);
    await writeGatewaySession('team-a', {
      strategy: 'manual-token',
      token: 'delegated-token',
      refreshedAt: '2026-04-23T00:00:00.000Z',
    });

    const stdout = capture();
    const exitCode = await createCli().run(['ide', 'auth', 'refresh', 'team-a', '--json'], {
      stdout,
      stderr: capture(),
    });

    expect(exitCode).toBe(0);
    expect(JSON.parse(stdout.toString())).toEqual({
      id: 'team-a',
      label: 'Team A',
      mode: 'beginningdb.gateway',
      gatewayUrl: 'http://127.0.0.1:8787',
      workspaceId: 'fs-1',
      filesystemId: 'fs-1',
      pathPrefix: '/',
      auth: {
        kind: 'gateway-token',
        token: 'delegated-token',
        canRefresh: false,
        sessionKind: 'manual-token',
      },
    });
  });

  it('refreshes a discovered org workspace profile through its source gateway connection', async () => {
    writeIdeProfiles([
      {
        id: 'staging-gateway',
        label: 'Staging Gateway',
        mode: 'beginningdb.gateway',
        gatewayUrl: 'http://127.0.0.1:8787',
        workspaceId: 'staging-gateway',
        filesystemId: 'staging-gateway',
        pathPrefix: '/',
      },
      {
        id: 'fs-docs',
        label: 'Docs',
        mode: 'beginningdb.gateway',
        gatewayUrl: 'http://127.0.0.1:8787',
        workspaceId: 'fs-docs',
        filesystemId: 'fs-docs',
        pathPrefix: '/',
        gatewayConnectionId: 'staging-gateway',
        orgId: 'org-acme',
        rebacResource: { type: 'library', id: 'fs-docs' },
      },
    ]);
    await writeGatewaySession('staging-gateway', {
      strategy: 'manual-token',
      token: 'dah-access-token',
      refreshedAt: '2026-07-07T12:00:00.000Z',
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
        expect(init?.method).toBe('POST');
        expect(new Headers(init?.headers).get('authorization')).toBe('Bearer dah-access-token');
        expect(JSON.parse(String(init?.body))).toMatchObject({ workspaceId: 'fs-docs' });
        return Response.json({
          token: 'child-token-docs',
          expiresAt: 1783429200,
          jti: 'ct-jti-docs',
        });
      })
    );

    const stdout = capture();
    const stderr = capture();
    const exitCode = await createCli().run(['ide', 'auth', 'refresh', 'fs-docs', '--json'], {
      stdout,
      stderr,
    });

    expect(exitCode).toBe(0);
    expect(stderr.toString()).toBe('');
    expect(JSON.parse(stdout.toString())).toEqual({
      id: 'fs-docs',
      label: 'Docs',
      mode: 'beginningdb.gateway',
      gatewayUrl: 'http://127.0.0.1:8787',
      workspaceId: 'fs-docs',
      filesystemId: 'fs-docs',
      pathPrefix: '/',
      gatewayConnectionId: 'staging-gateway',
      orgId: 'org-acme',
      rebacResource: { type: 'library', id: 'fs-docs' },
      auth: {
        kind: 'delegated-vfs',
        token: 'child-token-docs',
        expiresAt: '2026-07-07T13:00:00.000Z',
        canRefresh: false,
        strategy: 'manual-token',
        jti: 'ct-jti-docs',
      },
    });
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
