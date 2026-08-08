import { describe, expect, it, vi } from 'vitest';
import { refreshGatewaySessionAuth, isNearExpiry } from '../../../src/services/ide/gateway-refresh.js';
import type { GatewaySessionRecord } from '../../../src/services/ide/types.js';

describe('refreshGatewaySessionAuth', () => {
  it('returns a manual-token gateway session unchanged', async () => {
    const session: GatewaySessionRecord = {
      strategy: 'manual-token',
      token: 'delegated-token',
      tokenExpiresAt: '2026-04-24T07:00:00.000Z',
      refreshedAt: '2026-04-24T06:55:00.000Z',
    };

    await expect(
      refreshGatewaySessionAuth({
        session,
        getRefreshSecret: vi.fn(),
        dahRefresh: vi.fn(),
      })
    ).resolves.toEqual({
      session,
      secret: undefined,
    });
  });

  it('refreshes a managed session through DAH token refresh', async () => {
    const session: GatewaySessionRecord = {
      strategy: 'managed-session',
      token: 'old-dah-token',
      tokenExpiresAt: '2026-04-24T07:00:00.000Z',
      refreshedAt: '2026-04-24T06:55:00.000Z',
      dahOrigin: 'https://auth-staging-main.darwinian.dev',
      subject: 'user-123',
      email: 'user@example.com',
    };

    const dahRefresh = vi.fn().mockResolvedValue({
      accessToken: 'new-dah-token',
      refreshToken: 'new-refresh-token',
      expiresAt: '2026-04-24T07:15:00.000Z',
      subject: 'user-123',
      email: 'user@example.com',
    });

    const result = await refreshGatewaySessionAuth({
      now: () => new Date('2026-04-24T06:58:00.000Z'),
      session,
      getRefreshSecret: vi.fn().mockResolvedValue({
        strategy: 'managed-session',
        refreshToken: 'old-refresh-token',
      }),
      dahRefresh,
    });

    expect(result).toEqual({
      session: {
        ...session,
        token: 'new-dah-token',
        tokenExpiresAt: '2026-04-24T07:15:00.000Z',
        refreshedAt: '2026-04-24T06:58:00.000Z',
        subject: 'user-123',
        email: 'user@example.com',
      },
      secret: {
        strategy: 'managed-session',
        refreshToken: 'new-refresh-token',
      },
    });

    expect(dahRefresh).toHaveBeenCalledWith({
      origin: 'https://auth-staging-main.darwinian.dev',
      refreshToken: 'old-refresh-token',
    });
  });

  it('throws when the managed-session refresh secret is missing', async () => {
    const session: GatewaySessionRecord = {
      strategy: 'managed-session',
      token: 'old-dah-token',
      tokenExpiresAt: '2026-04-24T07:00:00.000Z',
      refreshedAt: '2026-04-24T06:55:00.000Z',
      dahOrigin: 'https://auth-staging-main.darwinian.dev',
      subject: 'user-123',
    };

    await expect(
      refreshGatewaySessionAuth({
        session,
        getRefreshSecret: vi.fn().mockResolvedValue(undefined),
        dahRefresh: vi.fn(),
      })
    ).rejects.toThrow(/refresh secret/i);
  });
});

describe('isNearExpiry', () => {
  it('returns true when the expiry is within 60 seconds', () => {
    expect(isNearExpiry('2026-04-24T07:00:00.000Z', new Date('2026-04-24T06:59:30.000Z'))).toBe(true);
  });

  it('returns false when the expiry is more than 60 seconds away', () => {
    expect(isNearExpiry('2026-04-24T07:00:00.000Z', new Date('2026-04-24T06:58:00.000Z'))).toBe(false);
  });

  it('returns false when expiresAt is undefined', () => {
    expect(isNearExpiry(undefined, new Date())).toBe(false);
  });
});

describe('refreshGatewaySessionAuth audience continuity', () => {
  const baseSession = {
    strategy: 'managed-session' as const,
    token: 'old-dah-token',
    tokenExpiresAt: '2026-04-24T07:00:00.000Z',
    refreshedAt: '2026-04-24T06:55:00.000Z',
    dahOrigin: 'https://auth-staging-main.darwinian.dev',
    subject: 'user-123',
  };

  function stubRefresh() {
    return vi.fn().mockResolvedValue({
      accessToken: 'new-dah-token',
      refreshToken: 'new-refresh-token',
      expiresAt: '2026-04-24T07:15:00.000Z',
      subject: 'user-123',
    });
  }

  function stubSecret() {
    return vi.fn().mockResolvedValue({
      strategy: 'managed-session',
      refreshToken: 'old-refresh-token',
    });
  }

  it('refreshes against the audience the session was minted for', async () => {
    const dahRefresh = stubRefresh();

    await refreshGatewaySessionAuth({
      session: {
        ...baseSession,
        dahResource: 'https://storage.example.test',
        dahClientId: 'custom-cli',
      },
      getRefreshSecret: stubSecret(),
      dahRefresh,
    });

    expect(dahRefresh).toHaveBeenCalledWith(
      expect.objectContaining({
        origin: 'https://auth-staging-main.darwinian.dev',
        resource: 'https://storage.example.test',
        clientId: 'custom-cli',
      }),
    );
  });

  it('leaves resource and client id unset for sessions stored before overrides existed', async () => {
    const dahRefresh = stubRefresh();

    await refreshGatewaySessionAuth({
      session: baseSession,
      getRefreshSecret: stubSecret(),
      dahRefresh,
    });

    const passed = dahRefresh.mock.calls[0]![0] as Record<string, unknown>;
    expect(passed.resource).toBeUndefined();
    expect(passed.clientId).toBeUndefined();
  });

  it('carries the audience forward so the next refresh still matches', async () => {
    const result = await refreshGatewaySessionAuth({
      now: () => new Date('2026-04-24T06:58:00.000Z'),
      session: {
        ...baseSession,
        dahResource: 'https://storage.example.test',
        dahClientId: 'custom-cli',
      },
      getRefreshSecret: stubSecret(),
      dahRefresh: stubRefresh(),
    });

    expect(result.session).toMatchObject({
      dahResource: 'https://storage.example.test',
      dahClientId: 'custom-cli',
    });
  });
});
