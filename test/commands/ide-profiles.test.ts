import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { createCli } from '../../src/cli.js';
import { writeIdeProfiles } from '../../src/services/ide/profile-store.js';

let tmpHome: string;

beforeEach(() => {
  tmpHome = path.join(tmpdir(), `bgng-ide-profiles-${Date.now()}`);
  process.env['BGNG_HOME'] = tmpHome;
  writeIdeProfiles([
    {
      id: 'local',
      label: 'Local',
      mode: 'beginningdb.direct',
      baseUrl: 'http://127.0.0.1:18080',
      tenantId: 1,
      filesystemId: 'ide-smoke',
      pathPrefix: '/.bgdb-vfs/filesystems/ide-smoke',
    },
  ]);
});

afterEach(() => {
  delete process.env['BGNG_HOME'];
  if (existsSync(tmpHome)) {
    rmSync(tmpHome, { recursive: true, force: true });
  }
});

describe('bgng ide profiles', () => {
  it('lists persisted profiles as JSON', async () => {
    const stdout = capture();
    const exitCode = await createCli().run(['ide', 'profiles', 'list', '--json'], {
      stdout,
      stderr: capture(),
    });

    expect(exitCode).toBe(0);
    expect(JSON.parse(stdout.toString())).toEqual({
      profiles: [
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
      ],
    });
  });

  it('shows a persisted profile as JSON', async () => {
    const stdout = capture();
    const exitCode = await createCli().run(['ide', 'profiles', 'show', 'local', '--json'], {
      stdout,
      stderr: capture(),
    });

    expect(exitCode).toBe(0);
    expect(JSON.parse(stdout.toString())).toEqual({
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
