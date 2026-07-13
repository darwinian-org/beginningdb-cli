import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { getIdeDir, getIdeProfilesPath, readIdeProfiles, writeIdeProfiles } from '../../../src/services/ide/profile-store.js';

let tmpHome: string;

beforeEach(() => {
  tmpHome = path.join(tmpdir(), `bgng-ide-profile-store-${Date.now()}`);
  process.env['BGNG_HOME'] = tmpHome;
});

afterEach(() => {
  delete process.env['BGNG_HOME'];
  if (existsSync(tmpHome)) {
    rmSync(tmpHome, { recursive: true, force: true });
  }
});

describe('profile store paths', () => {
  it('stores IDE profile state under $BGNG_HOME/ide', () => {
    expect(getIdeDir()).toBe(path.join(tmpHome, 'ide'));
    expect(getIdeProfilesPath()).toBe(path.join(tmpHome, 'ide', 'profiles.json'));
  });
});

describe('readIdeProfiles', () => {
  it('returns an empty list when the profile store does not exist', () => {
    expect(readIdeProfiles()).toEqual([]);
  });

  it('should migrate legacy gateway mode strings to beginningdb.gateway when reading profiles', () => {
    mkdirSync(path.dirname(getIdeProfilesPath()), { recursive: true });
    writeFileSync(
      getIdeProfilesPath(),
      `${JSON.stringify(
        [
          {
            id: 'legacy-iminds',
            label: 'Legacy iMinds',
            mode: 'iminds.gateway',
            gatewayUrl: 'https://gateway.example.com',
            filesystemId: 'workspace-123',
            pathPrefix: '/',
          },
          {
            id: 'legacy-darwinian',
            label: 'Legacy Darwinian',
            mode: 'darwinian.gateway',
            gatewayUrl: 'https://gateway.example.com',
            filesystemId: 'workspace-456',
            pathPrefix: '/',
          },
        ],
        null,
        2
      )}\n`,
      'utf8'
    );

    expect(readIdeProfiles()).toEqual([
      {
        id: 'legacy-iminds',
        label: 'Legacy iMinds',
        mode: 'beginningdb.gateway',
        gatewayUrl: 'https://gateway.example.com',
        workspaceId: 'workspace-123',
        filesystemId: 'workspace-123',
        pathPrefix: '/',
      },
      {
        id: 'legacy-darwinian',
        label: 'Legacy Darwinian',
        mode: 'beginningdb.gateway',
        gatewayUrl: 'https://gateway.example.com',
        workspaceId: 'workspace-456',
        filesystemId: 'workspace-456',
        pathPrefix: '/',
      },
    ]);
    expect(readFileSync(getIdeProfilesPath(), 'utf8')).not.toMatch(/iminds\.gateway|darwinian\.gateway/);
  });
});

describe('writeIdeProfiles', () => {
  it('persists non-secret profile records to profiles.json', () => {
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

    expect(readIdeProfiles()).toEqual([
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
  });
});
