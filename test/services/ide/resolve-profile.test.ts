import { describe, expect, it, vi } from 'vitest';
import { mintGatewayChildToken, resolveIdeProfile } from '../../../src/services/ide/resolve-profile.js';
import type { IdeProfileRecord } from '../../../src/services/ide/types.js';

describe('resolveIdeProfile', () => {
  it('resolves a direct profile with bearer auth payload', async () => {
    const profile: IdeProfileRecord = {
      id: 'local',
      label: 'Local',
      mode: 'beginningdb.direct',
      baseUrl: 'http://127.0.0.1:18080',
      tenantId: 1,
      workspaceId: 'ide-smoke',
      filesystemId: 'ide-smoke',
      pathPrefix: '/.bgdb-vfs/filesystems/ide-smoke',
    };

    const resolved = await resolveIdeProfile(profile, {
      getDirectToken: vi.fn().mockResolvedValue('secret-token'),
      getGatewaySession: vi.fn(),
    });

    expect(resolved).toEqual({
      ...profile,
      auth: {
        kind: 'bearer',
        token: 'secret-token',
      },
    });
  });

  it('resolves a manual gateway profile with provider-neutral token auth', async () => {
    const profile: IdeProfileRecord = {
      id: 'team-a',
      label: 'Team A',
      mode: 'beginningdb.gateway',
      gatewayUrl: 'https://gateway.example.com',
      workspaceId: 'workspace-123',
      filesystemId: 'workspace-123',
      pathPrefix: '/',
    };

    const resolved = await resolveIdeProfile(profile, {
      getDirectToken: vi.fn(),
      getGatewaySession: vi.fn().mockResolvedValue({
        strategy: 'manual-token',
        token: 'delegated-token',
        tokenExpiresAt: '2026-04-24T07:00:00.000Z',
        refreshedAt: '2026-04-24T06:55:00.000Z',
      }),
    });

    expect(resolved).toEqual({
      ...profile,
      auth: {
        kind: 'gateway-token',
        token: 'delegated-token',
        expiresAt: '2026-04-24T07:00:00.000Z',
        canRefresh: false,
        sessionKind: 'manual-token',
      },
    });
  });

  it('resolves a managed-session gateway profile with refreshable session auth', async () => {
    const profile: IdeProfileRecord = {
      id: 'team-a',
      label: 'Team A',
      mode: 'beginningdb.gateway',
      gatewayUrl: 'https://gateway.example.com',
      workspaceId: 'workspace-123',
      filesystemId: 'workspace-123',
      pathPrefix: '/',
    };

    const resolved = await resolveIdeProfile(profile, {
      getDirectToken: vi.fn(),
      getGatewaySession: vi.fn().mockResolvedValue({
        strategy: 'managed-session',
        token: 'dah-access-token',
        tokenExpiresAt: '2026-04-24T07:00:00.000Z',
        refreshedAt: '2026-04-24T06:55:00.000Z',
        dahOrigin: 'https://auth-staging-main.darwinian.dev',
        subject: 'user-123',
        email: 'user@example.com',
      }),
    });

    expect(resolved).toEqual({
      ...profile,
      auth: {
        kind: 'gateway-session',
        token: 'dah-access-token',
        expiresAt: '2026-04-24T07:00:00.000Z',
        canRefresh: true,
        sessionKind: 'managed-session',
        subject: 'user-123',
        email: 'user@example.com',
      },
    });
  });

  it('resolves a direct profile without a token for local development mode', async () => {
    await expect(
      resolveIdeProfile(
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
          getDirectToken: vi.fn().mockResolvedValue(undefined),
          getGatewaySession: vi.fn(),
        }
      )
    ).resolves.toEqual({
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
        token: '',
      },
    });
  });

  it('resolves a discovered org workspace profile into a delegated VFS child token', async () => {
    const profile: IdeProfileRecord = {
      id: 'fs_docs',
      label: 'Docs',
      mode: 'beginningdb.gateway',
      gatewayUrl: 'https://gateway.example.com',
      workspaceId: 'fs_docs',
      filesystemId: 'fs_docs',
      pathPrefix: '/',
      gatewayConnectionId: 'staging-gateway',
      orgId: 'org_acme',
      rebacResource: { type: 'library', id: 'fs_docs' },
    };
    const mintGatewayChildToken = vi.fn().mockResolvedValue({
      token: 'child-token-docs',
      expiresAt: '2026-07-07T13:00:00.000Z',
      jti: 'ct-jti-docs',
    });

    const resolved = await resolveIdeProfile(profile, {
      getDirectToken: vi.fn(),
      getGatewaySession: vi.fn(async profileId => {
        expect(profileId).toBe('staging-gateway');
        return {
          strategy: 'manual-token',
          token: 'dah-at-native',
          refreshedAt: '2026-07-07T12:00:00.000Z',
        };
      }),
      mintGatewayChildToken,
    });

    expect(mintGatewayChildToken).toHaveBeenCalledWith({
      gatewayUrl: 'https://gateway.example.com',
      accessToken: 'dah-at-native',
      workspaceId: 'fs_docs',
    });
    expect(resolved).toEqual({
      ...profile,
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

  it('uses BeginningDB-supported default scopes for delegated VFS tokens', async () => {
    const fetchFn = vi.fn(async () => new Response(JSON.stringify({ token: 'child-token' }), { status: 200 }));

    await mintGatewayChildToken(
      {
        gatewayUrl: 'https://gateway.example.com',
        accessToken: 'dah-access-token',
        workspaceId: 'fs_docs',
      },
      fetchFn as unknown as typeof fetch
    );

    const [url, init] = fetchFn.mock.calls[0] ?? [];
    expect(url?.toString()).toBe('https://gateway.example.com/auth/token');
    expect(JSON.parse(init?.body as string)).toEqual({
      workspaceId: 'fs_docs',
      scopes: ['content.read', 'content.write', 'metadata.read', 'paths.write'],
    });
  });
});
