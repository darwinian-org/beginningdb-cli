import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { vi } from 'vitest';

const installerMocks = vi.hoisted(() => ({
  installAcquiredIdeVsix: vi.fn().mockResolvedValue({
    installPath: '/tmp/extensions/beginningdb.beginningdb-cloudfs-0.1.0',
    source: { kind: 'github-release', version: '0.1.0' },
  }),
}));

const launcherMocks = vi.hoisted(() => ({
  openStockVsCode: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../../src/services/ide/installer.js', async () => {
  const actual = await vi.importActual<typeof import('../../src/services/ide/installer.js')>(
    '../../src/services/ide/installer.js'
  );
  return {
    ...actual,
    installAcquiredIdeVsix: installerMocks.installAcquiredIdeVsix,
  };
});

vi.mock('../../src/services/ide/launcher.js', async () => {
  const actual = await vi.importActual<typeof import('../../src/services/ide/launcher.js')>(
    '../../src/services/ide/launcher.js'
  );
  return {
    ...actual,
    openStockVsCode: launcherMocks.openStockVsCode,
  };
});

import { createCli } from '../../src/cli.js';

let tmpHome: string;

beforeEach(() => {
  launcherMocks.openStockVsCode.mockClear();
  tmpHome = path.join(tmpdir(), `bgng-ide-lifecycle-${Date.now()}`);
  process.env['BGNG_HOME'] = tmpHome;
  mkdirSync(tmpHome, { recursive: true });
});

afterEach(() => {
  delete process.env['BGNG_HOME'];
  delete process.env['BGNG_IDE_VSIX_PATH'];
  delete process.env['BGNG_IDE_VSCODE_EXTENSIONS_DIR'];
  delete process.env['BGNG_IDE_VSCODE_APP'];
  if (existsSync(tmpHome)) {
    rmSync(tmpHome, { recursive: true, force: true });
  }
});

describe('bgng ide install', () => {
  it('installs a VSIX into the configured extension directory', async () => {
    const fakeVsix = path.join(tmpHome, 'beginningdb-cloudfs-0.1.0.vsix');
    writeFileSync(fakeVsix, 'dummy');
    process.env['BGNG_IDE_VSIX_PATH'] = fakeVsix;
    process.env['BGNG_IDE_VSCODE_EXTENSIONS_DIR'] = path.join(tmpHome, '.vscode', 'extensions');

    const stdout = capture();
    const stderr = capture();
    const exitCode = await createCli().run(['ide', 'install', '--json'], {
      stdout,
      stderr,
    });

    expect(exitCode).toBe(0);
    const result = JSON.parse(stdout.toString());
    expect(result.target).toBe('stock-vscode');
    expect(result.extensionsDir).toContain('.vscode/extensions');
    expect(result.extension).toEqual({
      version: '0.1.0',
      source: 'github-release',
    });
    expect(stdout.toString()).not.toContain('/private/temp');
    expect(result).not.toHaveProperty('vsixPath');
    expect(stderr.toString()).toBe('');
  });
});

describe('bgng ide open', () => {
  it('records launch metadata for the selected profile and target', async () => {
    const extensionsDir = path.join(tmpHome, '.vscode', 'extensions');
    const installDir = path.join(extensionsDir, 'beginningdb.beginningdb-cloudfs-0.1.0');
    mkdirSync(installDir, { recursive: true });
    process.env['BGNG_IDE_VSCODE_APP'] = '/Applications/Visual Studio Code.app';

    const stdout = capture();
    const exitCode = await createCli().run(
      ['ide', 'open', '--profile', 'local', '--workspace', 'bgdbfs://local/', '--json'],
      { stdout, stderr: capture() }
    );

    expect(exitCode).toBe(0);
    expect(JSON.parse(stdout.toString())).toEqual({
      target: 'stock-vscode',
      profileId: 'local',
      workspaceOrUri: 'bgdbfs://local/',
    });
    expect(launcherMocks.openStockVsCode).toHaveBeenCalledWith({
      appPath: '/Applications/Visual Studio Code.app',
      workspaceOrUri: 'bgdbfs://local/',
    });
  });
});

describe('bgng ide doctor', () => {
  it('reports install and runtime metadata status as JSON', async () => {
    const runtimeDir = path.join(tmpHome, 'ide');
    mkdirSync(runtimeDir, { recursive: true });
    writeFileSync(
      path.join(runtimeDir, 'runtime.json'),
      JSON.stringify({ cliContractVersion: 1, selectedTarget: 'stock-vscode' })
    );
    process.env['BGNG_IDE_VSCODE_EXTENSIONS_DIR'] = path.join(tmpHome, '.vscode', 'extensions');

    const stdout = capture();
    const exitCode = await createCli().run(['ide', 'doctor', '--json'], {
      stdout,
      stderr: capture(),
    });

    expect(exitCode).toBe(0);
    expect(JSON.parse(stdout.toString())).toMatchObject({
      runtimeMetadata: {
        cliContractVersion: 1,
        selectedTarget: 'stock-vscode',
      },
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
