import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { extensionInstallDirName, installVsix } from '../../../src/services/ide/vsix.js';

let tmp: string;

beforeEach(() => {
  tmp = path.join(tmpdir(), `bgng-vsix-${Date.now()}`);
  mkdirSync(tmp, { recursive: true });
});

afterEach(() => {
  if (existsSync(tmp)) {
    rmSync(tmp, { recursive: true, force: true });
  }
});

describe('extensionInstallDirName', () => {
  it('derives the installed extension directory name from publisher, name, and version', () => {
    expect(
      extensionInstallDirName({
        publisher: 'beginningdb',
        name: 'beginningdb-cloudfs',
        version: '0.1.0',
      })
    ).toBe('beginningdb.beginningdb-cloudfs-0.1.0');
  });
});

describe('installVsix', () => {
  it('removes older installed versions and extracts the target vsix', async () => {
    const extensionsDir = path.join(tmp, 'extensions');
    mkdirSync(path.join(extensionsDir, 'beginningdb.beginningdb-cloudfs-0.0.9'), { recursive: true });
    const unzip = vi.fn().mockResolvedValue(undefined);

    const installPath = await installVsix({
      vsixPath: '/tmp/beginningdb-cloudfs-0.1.0.vsix',
      extensionsDir,
      manifest: {
        publisher: 'beginningdb',
        name: 'beginningdb-cloudfs',
        version: '0.1.0',
      },
      unzip,
    });

    expect(installPath).toBe(path.join(extensionsDir, 'beginningdb.beginningdb-cloudfs-0.1.0'));
    expect(existsSync(path.join(extensionsDir, 'beginningdb.beginningdb-cloudfs-0.0.9'))).toBe(false);
    expect(unzip).toHaveBeenCalledWith(
      '/tmp/beginningdb-cloudfs-0.1.0.vsix',
      path.join(extensionsDir, 'beginningdb.beginningdb-cloudfs-0.1.0')
    );
  });
});
