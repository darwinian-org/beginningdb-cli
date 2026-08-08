import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';

const dahMocks = vi.hoisted(() => ({
  dahLogin: vi.fn(),
  DAH_DEFAULT_ORIGIN: 'https://auth-staging-main.darwinian.dev',
}));

vi.mock('../../src/services/ide/dah-device-flow.js', () => ({
  dahLogin: dahMocks.dahLogin,
  dahRefresh: vi.fn(),
  dahRevoke: vi.fn(),
  DAH_DEFAULT_ORIGIN: dahMocks.DAH_DEFAULT_ORIGIN,
  DAH_BGDB_CLIENT_ID: 'bgdb-cli',
  DAH_BGDB_RESOURCE: 'https://storage.darwinian.dev',
  DAH_SCOPE: 'openid email offline_access',
  DAH_REDIRECT_URI: 'http://127.0.0.1:8976/callback',
}));

import { createCli } from '../../src/cli.js';
import { writeIdeProfiles } from '../../src/services/ide/profile-store.js';
import { readIdeSessionStore } from '../../src/services/ide/session-store.js';
import { readIdeSecretStore } from '../../src/services/ide/secret-store.js';

let tmpHome: string;

beforeEach(() => {
  tmpHome = path.join(tmpdir(), `bgng-ide-gateway-refreshable-login-${Date.now()}`);
  process.env['BGNG_HOME'] = tmpHome;
  writeIdeProfiles([
    {
      id: 'team-a',
      label: 'Team A',
      mode: 'beginningdb.gateway',
      gatewayUrl: 'https://gateway.example.com',
      filesystemId: 'fs-1',
      pathPrefix: '/',
    },
  ]);
  dahMocks.dahLogin.mockReset();
});

afterEach(() => {
  delete process.env['BGNG_HOME'];
  if (existsSync(tmpHome)) {
    rmSync(tmpHome, { recursive: true, force: true });
  }
});

describe('bgng ide login DAH device-flow gateway bootstrap', () => {
  it('creates a DAH-backed gateway session and stores refresh material', async () => {
    dahMocks.dahLogin.mockResolvedValue({
      accessToken: 'dah-access-token',
      refreshToken: 'dah-refresh-token',
      expiresAt: '2026-04-24T07:15:00.000Z',
      subject: 'user-123',
      email: 'user@example.com',
    });

    const stdout = capture();
    const exitCode = await createCli().run(
      ['ide', 'login', '--profile', 'team-a'],
      { stdout, stderr: capture() }
    );

    expect(exitCode).toBe(0);
    expect(dahMocks.dahLogin).toHaveBeenCalledWith(
      expect.objectContaining({
        origin: 'https://auth-staging-main.darwinian.dev',
      })
    );

    expect(readIdeSessionStore()).toEqual({
      gatewaySessions: {
        'team-a': {
          strategy: 'managed-session',
          token: 'dah-access-token',
          tokenExpiresAt: '2026-04-24T07:15:00.000Z',
          refreshedAt: expect.any(String),
          dahOrigin: 'https://auth-staging-main.darwinian.dev',
          subject: 'user-123',
          email: 'user@example.com',
        },
      },
    });
    expect(readIdeSecretStore()).toEqual({
      directTokens: {},
      gatewayRefreshSecrets: {
        'team-a': {
          strategy: 'managed-session',
          refreshToken: 'dah-refresh-token',
        },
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
