import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { createCli } from '../../src/cli.js';
import { getIdeProfilesPath, writeIdeProfiles } from '../../src/services/ide/profile-store.js';
import { readIdeSecretStore } from '../../src/services/ide/secret-store.js';
import { readIdeSessionStore } from '../../src/services/ide/session-store.js';

let tmpHome: string;

beforeEach(() => {
  tmpHome = path.join(tmpdir(), `bgng-ide-login-${Date.now()}`);
  process.env['BGNG_HOME'] = tmpHome;
  writeIdeProfiles([
    {
      id: 'local',
      label: 'Local',
      mode: 'beginningdb.direct',
      baseUrl: 'http://127.0.0.1:18080',
      tenantId: 1,
      filesystemId: 'ide-smoke',
      pathPrefix: '/.bgdb-vfs/filesystems/ide-smoke',
    },
  ]);
});

afterEach(() => {
  delete process.env['BGNG_HOME'];
  if (existsSync(tmpHome)) {
    rmSync(tmpHome, { recursive: true, force: true });
  }
});

describe('bgng ide login', () => {
  it('stores a direct-mode token outside profiles.json', async () => {
    const stdout = capture();
    const stderr = capture();

    const exitCode = await createCli().run(
      ['ide', 'login', '--profile', 'local', '--token', 'secret-token'],
      { stdout, stderr }
    );

    expect(exitCode).toBe(0);
    expect(readIdeSecretStore()).toEqual({
      directTokens: {
        local: 'secret-token',
      },
      gatewayRefreshSecrets: {},
    });
    expect(readFileSync(getIdeProfilesPath(), 'utf8')).not.toContain('secret-token');
    expect(stderr.toString()).toBe('');
  });

  it('stores a gateway delegated token in sessions.json', async () => {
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

    const stdout = capture();
    const stderr = capture();

    const exitCode = await createCli().run(
      ['ide', 'login', '--profile', 'team-a', '--token', 'delegated-token'],
      { stdout, stderr }
    );

    expect(exitCode).toBe(0);
    expect(readIdeSessionStore()).toEqual({
      gatewaySessions: {
        'team-a': {
          strategy: 'manual-token',
          token: 'delegated-token',
          tokenExpiresAt: undefined,
          refreshedAt: expect.any(String),
        },
      },
    });
    expect(readFileSync(getIdeProfilesPath(), 'utf8')).not.toContain('delegated-token');
    expect(stderr.toString()).toBe('');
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
