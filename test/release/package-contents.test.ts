import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
// @ts-expect-error Release verification intentionally runs as plain ESM under Node.
import { validatePackResult } from '../../scripts/verify-package.mjs';

describe('public npm tarball contents', () => {
  it('contains only the audited release surface with executable binaries', () => {
    execFileSync('bun', ['run', 'build'], { stdio: 'pipe' });
    const output = execFileSync(
      'npm',
      ['pack', '--dry-run', '--json', '--ignore-scripts'],
      { encoding: 'utf8' },
    );
    const [pack] = JSON.parse(output) as Array<{
      name: string;
      version: string;
      files: Array<{ path: string; mode: number; size: number }>;
    }>;

    expect(() =>
      validatePackResult(pack, file => readFileSync(path.resolve(file))),
    ).not.toThrow();
    expect(pack.files.map(file => file.path)).not.toContain(
      'dist/bin/bgng.js.map',
    );
    expect(pack.files.find(file => file.path === 'dist/bin/bgng.js')?.mode).toBe(0o755);
    expect(pack.files.find(file => file.path === 'dist/bin/bgdb.js')?.mode).toBe(0o755);
  });

  it('rejects private and credential-bearing files', () => {
    const pack = {
      name: '@beginningdb/cli',
      version: '0.1.0',
      files: [
        { path: 'package.json', mode: 0o644, size: 1 },
        { path: 'README.md', mode: 0o644, size: 1 },
        { path: 'LICENSE', mode: 0o644, size: 1 },
        { path: 'NOTICE', mode: 0o644, size: 1 },
        { path: 'dist/bin/bgng.js', mode: 0o755, size: 1 },
        { path: 'dist/bin/bgdb.js', mode: 0o755, size: 1 },
        { path: '.env', mode: 0o600, size: 1 },
      ],
    };

    expect(() => validatePackResult(pack, () => Buffer.from('safe'))).toThrow(
      'Forbidden npm package path: .env',
    );
  });
});
