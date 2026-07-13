import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { createCli } from '../../src/cli.js';
import { writeIdeProfiles } from '../../src/services/ide/profile-store.js';

let tmpHome: string;

beforeEach(() => {
  tmpHome = path.join(tmpdir(), `bgng-ide-remove-repair-${Date.now()}`);
  process.env['BGNG_HOME'] = tmpHome;
});

afterEach(() => {
  delete process.env['BGNG_HOME'];
  delete process.env['BGNG_IDE_VSIX_PATH'];
  delete process.env['BGNG_IDE_VSCODE_EXTENSIONS_DIR'];
  if (existsSync(tmpHome)) {
    rmSync(tmpHome, { recursive: true, force: true });
  }
});

describe('bgng ide profiles remove', () => {
  it('removes a stored profile', async () => {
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

    const exitCode = await createCli().run(['ide', 'profiles', 'remove', 'local'], {
      stdout: capture(),
      stderr: capture(),
    });

    expect(exitCode).toBe(0);

    const stdout = capture();
    await createCli().run(['ide', 'profiles', 'list', '--json'], {
      stdout,
      stderr: capture(),
    });
    expect(JSON.parse(stdout.toString())).toEqual({ profiles: [] });
  });
});

describe('bgng ide repair', () => {
  it('reinstalls the extension when the expected install directory is missing', async () => {
    process.env['BGNG_IDE_VSCODE_EXTENSIONS_DIR'] = path.join(tmpHome, 'extensions');
    process.env['BGNG_IDE_VSIX_PATH'] =
      '/Users/pureicis/dev/beginning-db/apps/ide/extensions/beginningdb-cloudfs/beginningdb-cloudfs-0.1.0.vsix';

    const stdout = capture();
    const exitCode = await createCli().run(['ide', 'repair', '--json'], {
      stdout,
      stderr: capture(),
    });

    expect(exitCode).toBe(0);
    expect(JSON.parse(stdout.toString())).toMatchObject({
      repaired: true,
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
