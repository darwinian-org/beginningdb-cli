import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import {
  installAcquiredIdeVsix,
  installIdeVsix,
  repairIdeInstall,
} from '../../../src/services/ide/installer.js';

let tmp: string;

beforeEach(() => {
  tmp = path.join(tmpdir(), `bgng-ide-installer-${Date.now()}`);
  mkdirSync(tmp, { recursive: true });
});

afterEach(() => {
  if (existsSync(tmp)) {
    rmSync(tmp, { recursive: true, force: true });
  }
});

describe('installIdeVsix', () => {
  it('installs a VSIX into the stock VS Code extension directory and records runtime metadata', async () => {
    const extensionsDir = path.join(tmp, 'extensions');
    const runtimePath = path.join(tmp, 'runtime.json');
    const unzip = vi.fn().mockResolvedValue(undefined);
    const writeRuntimeMetadata = vi.fn();

    const installPath = await installIdeVsix({
      vsixPath: '/tmp/beginningdb-cloudfs-0.1.0.vsix',
      extensionsDir,
      runtimePath,
      writeRuntimeMetadata,
      unzip,
    });

    expect(installPath).toBe(path.join(extensionsDir, 'beginningdb.beginningdb-cloudfs-0.1.0'));
    expect(unzip).toHaveBeenCalled();
    expect(writeRuntimeMetadata).toHaveBeenCalledWith({
      cliContractVersion: 1,
      selectedTarget: 'stock-vscode',
    });
  });
});

describe('repairIdeInstall', () => {
  it('reinstalls when the expected extension directory is missing', async () => {
    const install = vi.fn().mockResolvedValue('/tmp/extensions/beginningdb.beginningdb-cloudfs-0.1.0');

    const repaired = await repairIdeInstall({
      extensionsDir: path.join(tmp, 'extensions'),
      expectedInstallDir: path.join(tmp, 'extensions', 'beginningdb.beginningdb-cloudfs-0.1.0'),
      install,
    });

    expect(repaired).toBe('/tmp/extensions/beginningdb.beginningdb-cloudfs-0.1.0');
    expect(install).toHaveBeenCalled();
  });

  it('returns the existing install path when no repair is needed', async () => {
    const expectedInstallDir = path.join(tmp, 'extensions', 'beginningdb.beginningdb-cloudfs-0.1.0');
    mkdirSync(expectedInstallDir, { recursive: true });
    const install = vi.fn();

    const repaired = await repairIdeInstall({
      extensionsDir: path.join(tmp, 'extensions'),
      expectedInstallDir,
      install,
    });

    expect(repaired).toBe(expectedInstallDir);
    expect(install).not.toHaveBeenCalled();
  });
});

describe('installAcquiredIdeVsix', () => {
  it('always cleans the acquired artifact after installation', async () => {
    const cleanup = vi.fn().mockResolvedValue(undefined);
    const acquire = vi.fn().mockResolvedValue({
      vsixPath: '/private/temp/beginningdb-cloudfs-0.1.0.vsix',
      source: { kind: 'github-release', version: '0.1.0' },
      cleanup,
    });
    const install = vi.fn().mockResolvedValue('/tmp/extensions/beginningdb.beginningdb-cloudfs-0.1.0');

    await expect(installAcquiredIdeVsix({ acquire, install })).resolves.toEqual({
      installPath: '/tmp/extensions/beginningdb.beginningdb-cloudfs-0.1.0',
      source: { kind: 'github-release', version: '0.1.0' },
    });
    expect(cleanup).toHaveBeenCalledOnce();
  });

  it('cleans the acquired artifact when installation fails', async () => {
    const cleanup = vi.fn().mockResolvedValue(undefined);
    const acquire = vi.fn().mockResolvedValue({
      vsixPath: '/private/temp/beginningdb-cloudfs-0.1.0.vsix',
      source: { kind: 'github-release', version: '0.1.0' },
      cleanup,
    });

    await expect(
      installAcquiredIdeVsix({
        acquire,
        install: vi.fn().mockRejectedValue(new Error('install failed')),
      }),
    ).rejects.toThrow('install failed');
    expect(cleanup).toHaveBeenCalledOnce();
  });
});
