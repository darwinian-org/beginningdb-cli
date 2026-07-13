import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import {
  getIdeSecretsPath,
  readIdeSecretStore,
  writeDirectToken,
  writeGatewayRefreshSecret
} from '../../../src/services/ide/secret-store.js';

let tmpHome: string;

beforeEach(() => {
  tmpHome = path.join(tmpdir(), `bgng-ide-secrets-${Date.now()}`);
  process.env['BGNG_HOME'] = tmpHome;
});

afterEach(() => {
  delete process.env['BGNG_HOME'];
  if (existsSync(tmpHome)) {
    rmSync(tmpHome, { recursive: true, force: true });
  }
});

describe('secret store', () => {
  it('stores direct-mode secrets under $BGNG_HOME/ide/secrets.json', async () => {
    await writeDirectToken('local', 'secret-token');

    expect(getIdeSecretsPath()).toBe(path.join(tmpHome, 'ide', 'secrets.json'));
    expect(readIdeSecretStore()).toEqual({
      directTokens: {
        local: 'secret-token',
      },
      gatewayRefreshSecrets: {},
    });
  });

  it('does not write secret data into the profile store path', async () => {
    await writeDirectToken('local', 'secret-token');

    expect(readFileSync(getIdeSecretsPath(), 'utf8')).toContain('secret-token');
    expect(getIdeSecretsPath()).not.toContain('profiles.json');
  });

  it('stores gateway refresh secrets separately from session metadata', async () => {
    await writeGatewayRefreshSecret('team-a', {
      strategy: 'managed-session',
      refreshToken: 'dah-refresh-token',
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
    expect(readFileSync(getIdeSecretsPath(), 'utf8')).toContain('dah-refresh-token');
  });

  it('should migrate legacy darwinian refresh secrets to managed-session when reading secrets', () => {
    mkdirSync(path.dirname(getIdeSecretsPath()), { recursive: true });
    writeFileSync(
      getIdeSecretsPath(),
      `${JSON.stringify(
        {
          directTokens: {},
          gatewayRefreshSecrets: {
            'team-a': {
              strategy: 'darwinian',
              refreshToken: 'dah-refresh-token',
            },
          },
        },
        null,
        2
      )}\n`,
      'utf8'
    );

    expect(readIdeSecretStore()).toEqual({
      directTokens: {},
      gatewayRefreshSecrets: {
        'team-a': {
          strategy: 'managed-session',
          refreshToken: 'dah-refresh-token',
        },
      },
    });
    expect(readFileSync(getIdeSecretsPath(), 'utf8')).not.toContain('"darwinian"');
  });
});
