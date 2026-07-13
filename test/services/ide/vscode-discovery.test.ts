import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { getVsCodeExtensionsDir, findVsCodeAppBundle } from '../../../src/services/ide/vscode-discovery.js';

let home: string;

beforeEach(() => {
  home = path.join(tmpdir(), `bgng-vscode-discovery-${Date.now()}`);
  process.env['HOME'] = home;
  process.env['USERPROFILE'] = home;
});

afterEach(() => {
  delete process.env['HOME'];
  delete process.env['USERPROFILE'];
  if (existsSync(home)) {
    rmSync(home, { recursive: true, force: true });
  }
});

describe('getVsCodeExtensionsDir', () => {
  it('resolves the standard macOS extension directory under the user home', () => {
    expect(getVsCodeExtensionsDir()).toBe(path.join(home, '.vscode', 'extensions'));
  });
});

describe('findVsCodeAppBundle', () => {
  it('prefers /Applications/Visual Studio Code.app when it exists', () => {
    expect(findVsCodeAppBundle({
      exists: appPath => appPath === '/Applications/Visual Studio Code.app',
    })).toBe('/Applications/Visual Studio Code.app');
  });

  it('falls back to ~/Applications/Visual Studio Code.app when needed', () => {
    const appPath = path.join(home, 'Applications', 'Visual Studio Code.app');
    mkdirSync(appPath, { recursive: true });

    expect(findVsCodeAppBundle({
      exists: candidate => candidate === appPath,
    })).toBe(appPath);
  });
});
