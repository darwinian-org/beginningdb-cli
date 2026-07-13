import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import {
  createBgdbTarget,
  getActiveBgdbTargetName,
  listBgdbTargets,
  readBgdbTarget,
  removeBgdbTarget,
  setActiveBgdbTargetName,
} from '../../../src/services/bgdb/target-store.js';

let bgdbHome: string;

beforeEach(() => {
  bgdbHome = path.join(tmpdir(), `bgdb-target-store-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  process.env['BGDB_HOME'] = bgdbHome;
});

afterEach(() => {
  delete process.env['BGDB_HOME'];
  if (existsSync(bgdbHome)) {
    rmSync(bgdbHome, { recursive: true, force: true });
  }
});

describe('bgdb target store', () => {
  it('creates, reads, lists, activates, and removes targets without exposing secrets', () => {
    createBgdbTarget({
      name: 'local',
      baseUrl: 'http://127.0.0.1:18080/',
      tenantId: 42,
      token: 'secret-token',
      pathPrefix: '/workspace',
    });

    expect(readBgdbTarget('local')).toMatchObject({
      name: 'local',
      baseUrl: 'http://127.0.0.1:18080',
      tenantId: 42,
      hasToken: true,
      pathPrefix: '/workspace',
    });
    expect(readBgdbTarget('local')).not.toHaveProperty('token');

    expect(listBgdbTargets()).toEqual([
      expect.objectContaining({
        name: 'local',
        active: false,
        hasToken: true,
      }),
    ]);

    setActiveBgdbTargetName('local');
    expect(getActiveBgdbTargetName()).toBe('local');
    expect(listBgdbTargets()[0]).toMatchObject({ active: true });

    removeBgdbTarget('local');
    expect(listBgdbTargets()).toEqual([]);
    expect(getActiveBgdbTargetName()).toBeUndefined();
  });
});
