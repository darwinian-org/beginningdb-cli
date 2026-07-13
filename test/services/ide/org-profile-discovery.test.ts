import { describe, expect, it, vi } from 'vitest';
import { discoverOrgWorkspaceProfiles } from '../../../src/services/ide/org-profile-discovery.js';
import type { GatewayIdeProfileRecord } from '../../../src/services/ide/types.js';

function gatewayConnection(): GatewayIdeProfileRecord {
  return {
    id: 'staging-gateway',
    label: 'Staging Gateway',
    mode: 'beginningdb.gateway',
    gatewayUrl: 'https://gateway.example.com',
    workspaceId: 'staging-gateway',
    filesystemId: 'staging-gateway',
    pathPrefix: '/',
  };
}

describe('discoverOrgWorkspaceProfiles', () => {
  it('normalizes /profiles results into canonical workspace IDE profiles', async () => {
    const fetchFn = vi.fn(async () =>
      Response.json({
        profiles: [
          {
            id: 'fs_docs',
            workspaceId: 'fs_docs',
            filesystemId: 'fs_docs',
            orgId: 'org_acme',
            label: 'Docs',
            gatewayUrl: 'https://gateway.example.com',
            mode: 'beginningdb.gateway',
            rebacResource: { type: 'library', id: 'fs_docs' },
          },
        ],
      })
    ) as unknown as typeof fetch;

    const profiles = await discoverOrgWorkspaceProfiles({
      gatewayConnection: gatewayConnection(),
      accessToken: 'dah-at-native',
      fetchFn,
    });

    expect(fetchFn).toHaveBeenCalledWith(new URL('/profiles', 'https://gateway.example.com'), {
      headers: { authorization: 'Bearer dah-at-native' },
    });
    expect(profiles).toEqual([
      {
        id: 'fs_docs',
        label: 'Docs',
        mode: 'beginningdb.gateway',
        gatewayUrl: 'https://gateway.example.com',
        workspaceId: 'fs_docs',
        filesystemId: 'fs_docs',
        pathPrefix: '/',
        orgId: 'org_acme',
        gatewayConnectionId: 'staging-gateway',
        rebacResource: { type: 'library', id: 'fs_docs' },
      },
    ]);
  });

  it('rejects profile payloads with mismatched workspace and filesystem IDs', async () => {
    const fetchFn = vi.fn(async () =>
      Response.json({
        profiles: [
          {
            id: 'fs_docs',
            workspaceId: 'fs_docs',
            filesystemId: 'fs_code',
            label: 'Docs',
          },
        ],
      })
    ) as unknown as typeof fetch;

    await expect(
      discoverOrgWorkspaceProfiles({
        gatewayConnection: gatewayConnection(),
        accessToken: 'dah-at-native',
        fetchFn,
      })
    ).rejects.toThrow(/workspaceId and filesystemId must match/);
  });
});
