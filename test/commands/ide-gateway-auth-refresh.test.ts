import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';

const gatewayRefreshMocks = vi.hoisted(() => ({
  refreshGatewaySessionAuth: vi.fn(),
}));

vi.mock('../../src/services/ide/gateway-refresh.js', () => ({
  refreshGatewaySessionAuth: gatewayRefreshMocks.refreshGatewaySessionAuth,
}));

import { createCli } from '../../src/cli.js';
import { writeIdeProfiles } from '../../src/services/ide/profile-store.js';
import { readIdeSessionStore, writeGatewaySession } from '../../src/services/ide/session-store.js';
import {
  readIdeSecretStore,
  writeGatewayRefreshSecret
} from '../../src/services/ide/secret-store.js';

let tmpHome: string;

beforeEach(async () => {
  tmpHome = path.join(tmpdir(), `bgng-ide-gateway-auth-refresh-${Date.now()}`);
  process.env['BGNG_HOME'] = tmpHome;
  writeIdeProfiles([
    {
      id: 'team-a',
      label: 'Team A',
      mode: 'beginningdb.gateway',
      gatewayUrl: 'https://gateway.example.com',
      workspaceId: 'fs-1',
      filesystemId: 'fs-1',
      pathPrefix: '/',
    },
  ]);
  await writeGatewaySession('team-a', {
    strategy: 'managed-session',
    token: 'old-dah-token',
    tokenExpiresAt: '2026-04-24T07:00:00.000Z',
    refreshedAt: '2026-04-24T06:55:00.000Z',
    dahOrigin: 'https://auth-staging-main.darwinian.dev',
    subject: 'user-123',
    email: 'user@example.com',
  });
  await writeGatewayRefreshSecret('team-a', {
    strategy: 'managed-session',
    refreshToken: 'old-refresh-token',
  });
  gatewayRefreshMocks.refreshGatewaySessionAuth.mockReset();
});

afterEach(() => {
  delete process.env['BGNG_HOME'];
  if (existsSync(tmpHome)) {
    rmSync(tmpHome, { recursive: true, force: true });
  }
});

describe('bgng ide auth refresh gateway mode', () => {
  it('persists the refreshed gateway session and secret state', async () => {
    gatewayRefreshMocks.refreshGatewaySessionAuth.mockResolvedValue({
      session: {
        strategy: 'managed-session',
        token: 'new-dah-token',
        tokenExpiresAt: '2026-04-24T07:15:00.000Z',
        refreshedAt: '2026-04-24T06:58:00.000Z',
        dahOrigin: 'https://auth-staging-main.darwinian.dev',
        subject: 'user-123',
        email: 'user@example.com',
      },
      secret: {
        strategy: 'managed-session',
        refreshToken: 'new-refresh-token',
      },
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
      gatewayUrl: 'https://gateway.example.com',
      workspaceId: 'fs-1',
      filesystemId: 'fs-1',
      pathPrefix: '/',
      auth: {
        kind: 'gateway-session',
        token: 'new-dah-token',
        expiresAt: '2026-04-24T07:15:00.000Z',
        canRefresh: true,
        sessionKind: 'managed-session',
        subject: 'user-123',
        email: 'user@example.com',
      },
    });

    expect(readIdeSessionStore().gatewaySessions['team-a']).toMatchObject({
      token: 'new-dah-token',
      tokenExpiresAt: '2026-04-24T07:15:00.000Z',
    });
    expect(readIdeSecretStore().gatewayRefreshSecrets['team-a']).toEqual({
      strategy: 'managed-session',
      refreshToken: 'new-refresh-token',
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
