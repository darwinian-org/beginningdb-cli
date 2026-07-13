import { describe, expect, it } from 'vitest';
import { assertSuccessfulDirectProbe, probeDirectProfile } from '../../../src/services/ide/direct-probe.js';
import type { DirectIdeProfileRecord } from '../../../src/services/ide/types.js';

const directProfile: DirectIdeProfileRecord = {
  id: 'local',
  label: 'Local',
  mode: 'beginningdb.direct',
  baseUrl: 'http://127.0.0.1:18080',
  tenantId: 1,
  filesystemId: 'ide-smoke',
  pathPrefix: '/.bgdb-vfs/filesystems/ide-smoke',
};

describe('probeDirectProfile', () => {
  it('classifies auth as missing when the namespace probe returns 401 without a token', async () => {
    const responses = [
      new Response('ok', { status: 200 }),
      new Response('unauthorized', { status: 401 }),
    ];

    const result = await probeDirectProfile(directProfile, {}, {
      fetchFn: async () => responses.shift() as Response,
    });

    expect(result.health.ok).toBe(true);
    expect(result.namespace.ok).toBe(false);
    expect(result.authStatus).toBe('missing');
  });
});

describe('assertSuccessfulDirectProbe', () => {
  it('throws a namespace-specific error for missing filesystems', () => {
    expect(() =>
      assertSuccessfulDirectProbe({
        kind: 'direct-beginningdb',
        baseUrl: 'http://127.0.0.1:18080',
        pathPrefix: '/.bgdb-vfs/filesystems/missing',
        tokenPresent: false,
        verifiedAt: new Date().toISOString(),
        health: { ok: true, status: 200 },
        namespace: { ok: false, status: 404, error: 'not found' },
        authStatus: 'unknown',
      })
    ).toThrow(/namespace not found/i);
  });
});

