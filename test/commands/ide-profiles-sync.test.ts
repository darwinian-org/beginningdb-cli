import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { createCli } from '../../src/cli.js';
import { readIdeProfiles, writeIdeProfiles } from '../../src/services/ide/profile-store.js';
import { writeGatewaySession } from '../../src/services/ide/session-store.js';

let tmpHome: string;

beforeEach(async () => {
  tmpHome = path.join(tmpdir(), `bgng-ide-profiles-sync-${Date.now()}`);
  process.env['BGNG_HOME'] = tmpHome;
  writeIdeProfiles([
    {
      id: 'staging-gateway',
      label: 'Staging Gateway',
      mode: 'beginningdb.gateway',
      gatewayUrl: 'https://gateway.example.com',
      workspaceId: 'staging-gateway',
      filesystemId: 'staging-gateway',
      pathPrefix: '/',
    },
  ]);
  await writeGatewaySession('staging-gateway', {
    strategy: 'manual-token',
    token: 'dah-at-native',
    refreshedAt: '2026-07-07T12:00:00.000Z',
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env['BGNG_HOME'];
  if (existsSync(tmpHome)) {
    rmSync(tmpHome, { recursive: true, force: true });
  }
});

describe('bgng ide profiles sync', () => {
  it('syncs org workspace profiles from a gateway connection profile', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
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
      )
    );

    const stdout = capture();
    const stderr = capture();
    const exitCode = await createCli().run(
      ['ide', 'profiles', 'sync', '--from', 'staging-gateway', '--json'],
      { stdout, stderr }
    );

    expect(exitCode).toBe(0);
    expect(stderr.toString()).toBe('');
    expect(JSON.parse(stdout.toString())).toEqual({
      sourceProfileId: 'staging-gateway',
      syncedProfileIds: ['fs_docs'],
      profileCount: 2,
    });
    expect(readIdeProfiles()).toEqual([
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
      {
        id: 'staging-gateway',
        label: 'Staging Gateway',
        mode: 'beginningdb.gateway',
        gatewayUrl: 'https://gateway.example.com',
        workspaceId: 'staging-gateway',
        filesystemId: 'staging-gateway',
        pathPrefix: '/',
      },
    ]);
  });
});

function capture() {
  let value = '';
  return {
    write(chunk: string | Uint8Array) {
      value += typeof chunk === 'string' ? chunk : new TextDecoder().decode(chunk);
      return true;
    },
    toString() {
      return value;
    },
  };
}
