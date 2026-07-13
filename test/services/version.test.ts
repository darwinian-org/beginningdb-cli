import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createCli } from '../../src/cli.js';
import { createBgdbCli } from '../../src/bgdb-cli.js';
import { packageVersion, resolvePackageVersion } from '../../src/version.js';

describe('package version', () => {
  it('is shared by both CLI factories', () => {
    expect(packageVersion).toBe('0.1.0');
    expect(createCli().binaryVersion).toBe(packageVersion);
    expect(createBgdbCli().binaryVersion).toBe(packageVersion);
  });

  it.each([
    ['source', 'src/version.js', '../package.json'],
    ['compiled', 'dist/src/version.js', '../../package.json'],
  ])('resolves a valid version from the %s layout', (_name, modulePath, manifestPath) => {
    const root = mkdtempSync(path.join(tmpdir(), 'beginningdb-cli-version-'));
    try {
      const moduleFile = path.join(root, modulePath);
      const manifestFile = path.resolve(path.dirname(moduleFile), manifestPath);
      mkdirSync(path.dirname(moduleFile), { recursive: true });
      writeFileSync(manifestFile, JSON.stringify({ version: '1.2.3-beta.1+build.7' }));

      expect(resolvePackageVersion(pathToFileURL(moduleFile).href)).toBe(
        '1.2.3-beta.1+build.7',
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('rejects an invalid package version', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'beginningdb-cli-version-'));
    try {
      const moduleFile = path.join(root, 'src', 'version.js');
      mkdirSync(path.dirname(moduleFile), { recursive: true });
      writeFileSync(path.join(root, 'package.json'), JSON.stringify({ version: 'latest' }));

      expect(() => resolvePackageVersion(pathToFileURL(moduleFile).href)).toThrow(
        'BeginningDB CLI package version is missing or invalid',
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
