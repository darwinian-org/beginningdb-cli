import { describe, expect, it } from 'vitest';
import { validateIdeProfile, directIdePathPrefix } from '../../../src/services/ide/profile-validation.js';

describe('validateIdeProfile', () => {
  it('normalizes a direct BeginningDB profile and derives its path prefix', () => {
    const profile = validateIdeProfile({
      id: 'local',
      label: 'Local',
      mode: 'beginningdb.direct',
      baseUrl: 'http://127.0.0.1:18080/',
      tenantId: 1,
      filesystemId: 'ide-smoke',
    });

    expect(profile).toEqual({
      id: 'local',
      label: 'Local',
      mode: 'beginningdb.direct',
      baseUrl: 'http://127.0.0.1:18080',
      tenantId: 1,
      workspaceId: 'ide-smoke',
      filesystemId: 'ide-smoke',
      pathPrefix: '/.bgdb-vfs/filesystems/ide-smoke',
    });
  });

  it('accepts workspaceId as the canonical profile selector', () => {
    const profile = validateIdeProfile({
      id: 'fs-docs',
      label: 'Docs',
      mode: 'beginningdb.gateway',
      gatewayUrl: 'https://gateway.example.com/',
      workspaceId: 'fs_docs',
    });

    expect(profile).toEqual({
      id: 'fs-docs',
      label: 'Docs',
      mode: 'beginningdb.gateway',
      gatewayUrl: 'https://gateway.example.com',
      workspaceId: 'fs_docs',
      filesystemId: 'fs_docs',
      pathPrefix: '/',
    });
  });

  it('rejects mismatched workspaceId and filesystemId selectors', () => {
    expect(() =>
      validateIdeProfile({
        id: 'bad',
        label: 'Bad',
        mode: 'beginningdb.gateway',
        gatewayUrl: 'https://gateway.example.com/',
        workspaceId: 'fs_docs',
        filesystemId: 'fs_code',
      })
    ).toThrow(/workspaceId and filesystemId must match/);
  });

  it('rejects URLs that contain credentials or query strings', () => {
    expect(() =>
      validateIdeProfile({
        id: 'local',
        label: 'Local',
        mode: 'beginningdb.direct',
        baseUrl: 'http://user:pass@127.0.0.1:18080?token=bad',
        tenantId: 1,
        filesystemId: 'ide-smoke',
      })
    ).toThrow(/baseUrl/);
  });

  it('normalizes a gateway profile', () => {
    const profile = validateIdeProfile({
      id: 'team-a',
      label: 'Team A',
      mode: 'beginningdb.gateway',
      gatewayUrl: 'https://gateway.example.com/',
      filesystemId: 'workspace-123',
    });

    expect(profile).toEqual({
      id: 'team-a',
      label: 'Team A',
      mode: 'beginningdb.gateway',
      gatewayUrl: 'https://gateway.example.com',
      workspaceId: 'workspace-123',
      filesystemId: 'workspace-123',
      pathPrefix: '/',
    });
  });
});

describe('directIdePathPrefix', () => {
  it('derives a BeginningDB namespace path from filesystemId', () => {
    expect(directIdePathPrefix('workspace-123')).toBe('/.bgdb-vfs/filesystems/workspace-123');
  });
});
