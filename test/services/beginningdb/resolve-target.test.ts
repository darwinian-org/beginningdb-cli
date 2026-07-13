import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { writeIdeProfiles } from '../../../src/services/ide/profile-store.js';
import { writeDirectToken } from '../../../src/services/ide/secret-store.js';
import { resolveBeginningDbTarget, resolveDbPath, resolveSearchPathPrefix } from '../../../src/services/beginningdb/resolve-target.js';

let tmpHome: string;

beforeEach(() => {
  tmpHome = path.join(tmpdir(), `bgng-db-target-${Date.now()}`);
  process.env['BGNG_HOME'] = tmpHome;
});

afterEach(() => {
  delete process.env['BGNG_HOME'];
  if (existsSync(tmpHome)) {
    rmSync(tmpHome, { recursive: true, force: true });
  }
});

describe('resolveBeginningDbTarget', () => {
  it('resolves a direct ide profile with stored token', async () => {
    writeIdeProfiles([
      {
        id: 'local',
        label: 'Local',
        mode: 'beginningdb.direct',
        baseUrl: 'http://127.0.0.1:18080',
        tenantId: 7,
        filesystemId: 'fs-1',
        pathPrefix: '/.bgdb-vfs/filesystems/fs-1',
      },
    ]);
    await writeDirectToken('local', 'secret-token');

    const target = await resolveBeginningDbTarget({ profileId: 'local' });

    expect(target).toEqual({
      source: 'profile',
      profileId: 'local',
      baseUrl: 'http://127.0.0.1:18080',
      tenantId: 7,
      token: 'secret-token',
      pathPrefix: '/.bgdb-vfs/filesystems/fs-1',
    });
  });

  it('resolves explicit direct connection options', async () => {
    const target = await resolveBeginningDbTarget({
      baseUrl: 'http://127.0.0.1:18080/',
      tenantId: 11,
      token: 'token-1',
      filesystemId: 'workspace-7',
    });

    expect(target).toEqual({
      source: 'flags',
      baseUrl: 'http://127.0.0.1:18080',
      tenantId: 11,
      token: 'token-1',
      pathPrefix: '/.bgdb-vfs/filesystems/workspace-7',
    });
  });
});

describe('resolveDbPath', () => {
  const target = {
    source: 'profile' as const,
    profileId: 'local',
    baseUrl: 'http://127.0.0.1:18080',
    tenantId: 7,
    token: 'secret-token',
    pathPrefix: '/.bgdb-vfs/filesystems/fs-1',
  };

  it('prefixes profile-scoped paths by default', () => {
    expect(resolveDbPath(target, '/docs/readme.txt')).toBe('/.bgdb-vfs/filesystems/fs-1/docs/readme.txt');
  });

  it('preserves raw backend paths when requested', () => {
    expect(resolveDbPath(target, '/docs/readme.txt', { rawPaths: true })).toBe('/docs/readme.txt');
  });

  it('defaults search path prefix to the profile namespace', () => {
    expect(resolveSearchPathPrefix(target)).toBe('/.bgdb-vfs/filesystems/fs-1/');
  });
});
