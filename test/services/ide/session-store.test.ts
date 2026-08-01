import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { getIdeSessionsPath, readIdeSessionStore, writeGatewaySession } from '../../../src/services/ide/session-store.js';

let tmpHome: string;

beforeEach(() => {
  tmpHome = path.join(tmpdir(), `bgng-ide-sessions-${Date.now()}`);
  process.env['BGNG_HOME'] = tmpHome;
});

afterEach(() => {
  delete process.env['BGNG_HOME'];
  if (existsSync(tmpHome)) {
    rmSync(tmpHome, { recursive: true, force: true });
  }
});

describe('session store', () => {
  it('stores manual-token gateway sessions under $BGNG_HOME/ide/sessions.json', async () => {
    await writeGatewaySession('team-a', {
      strategy: 'manual-token',
      token: 'delegated-token',
      tokenExpiresAt: '2026-04-24T07:00:00.000Z',
      refreshedAt: '2026-04-23T00:00:00.000Z',
    });

    expect(getIdeSessionsPath()).toBe(path.join(tmpHome, 'ide', 'sessions.json'));
    expect(readIdeSessionStore()).toEqual({
      gatewaySessions: {
        'team-a': {
          strategy: 'manual-token',
          token: 'delegated-token',
          tokenExpiresAt: '2026-04-24T07:00:00.000Z',
          refreshedAt: '2026-04-23T00:00:00.000Z',
        },
      },
    });
  });

  it('stores managed gateway sessions with DAH refresh metadata', async () => {
    await writeGatewaySession('team-a', {
      strategy: 'managed-session',
      token: 'dah-access-token',
      tokenExpiresAt: '2026-04-24T07:00:00.000Z',
      refreshedAt: '2026-04-24T06:55:00.000Z',
      dahOrigin: 'https://auth-staging-main.darwinian.dev',
      subject: 'user-123',
      email: 'user@example.com',
    });

    expect(readIdeSessionStore()).toEqual({
      gatewaySessions: {
        'team-a': {
          strategy: 'managed-session',
          token: 'dah-access-token',
          tokenExpiresAt: '2026-04-24T07:00:00.000Z',
          refreshedAt: '2026-04-24T06:55:00.000Z',
          dahOrigin: 'https://auth-staging-main.darwinian.dev',
          subject: 'user-123',
          email: 'user@example.com',
        },
      },
    });
  });

  it('should migrate legacy darwinian gateway sessions to managed-session when reading sessions', () => {
    mkdirSync(path.dirname(getIdeSessionsPath()), { recursive: true });
    writeFileSync(
      getIdeSessionsPath(),
      `${JSON.stringify(
        {
          gatewaySessions: {
            'team-a': {
              strategy: 'darwinian',
              token: 'dah-access-token',
              tokenExpiresAt: '2026-04-24T07:00:00.000Z',
              refreshedAt: '2026-04-24T06:55:00.000Z',
              dahOrigin: 'https://auth-staging-main.darwinian.dev',
              subject: 'user-123',
              email: 'user@example.com',
            },
          },
        },
        null,
        2
      )}\n`,
      'utf8'
    );

    expect(readIdeSessionStore()).toEqual({
      gatewaySessions: {
        'team-a': {
          strategy: 'managed-session',
          token: 'dah-access-token',
          tokenExpiresAt: '2026-04-24T07:00:00.000Z',
          refreshedAt: '2026-04-24T06:55:00.000Z',
          dahOrigin: 'https://auth-staging-main.darwinian.dev',
          subject: 'user-123',
          email: 'user@example.com',
        },
      },
    });
    expect(readFileSync(getIdeSessionsPath(), 'utf8')).not.toContain('"darwinian"');
  });
});
