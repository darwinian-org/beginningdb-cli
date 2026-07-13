import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { getIdeRuntimePath, readIdeRuntimeMetadata, updateIdeRuntimeMetadata } from '../../../src/services/ide/runtime-metadata.js';
import { openStockVsCode } from '../../../src/services/ide/launcher.js';

let tmpHome: string;

beforeEach(() => {
  tmpHome = path.join(tmpdir(), `bgng-ide-launcher-${Date.now()}`);
  process.env['BGNG_HOME'] = tmpHome;
});

afterEach(() => {
  delete process.env['BGNG_HOME'];
  if (existsSync(tmpHome)) {
    rmSync(tmpHome, { recursive: true, force: true });
  }
});

describe('runtime metadata', () => {
  it('persists selected launch metadata under $BGNG_HOME/ide/runtime.json', () => {
    updateIdeRuntimeMetadata({
      cliContractVersion: 1,
      selectedTarget: 'stock-vscode',
      selectedProfileId: 'local',
    });

    expect(getIdeRuntimePath()).toBe(path.join(tmpHome, 'ide', 'runtime.json'));
    expect(readIdeRuntimeMetadata()).toEqual({
      cliContractVersion: 1,
      selectedTarget: 'stock-vscode',
      selectedProfileId: 'local',
    });
  });
});

describe('openStockVsCode', () => {
  it('launches Visual Studio Code through the macOS app bundle path', async () => {
    const exec = vi.fn().mockResolvedValue(undefined);

    await openStockVsCode({
      appPath: '/Applications/Visual Studio Code.app',
      workspaceOrUri: 'bgdbfs://local/',
      exec,
    });

    expect(exec).toHaveBeenCalledWith('open', [
      '-a',
      '/Applications/Visual Studio Code.app',
      '--args',
      'bgdbfs://local/',
    ]);
  });
});
