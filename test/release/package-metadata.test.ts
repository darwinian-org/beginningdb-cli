import { describe, expect, it } from 'vitest';
import manifest from '../../package.json';

describe('public npm package metadata', () => {
  it('declares the approved public package identity and release surface', () => {
    expect(manifest).toMatchObject({
      name: '@beginningdb/cli',
      version: '0.1.0',
      license: 'Apache-2.0',
      repository: {
        type: 'git',
        url: 'git+https://github.com/iminds-io/beginningdb-cli.git',
      },
      bugs: {
        url: 'https://github.com/iminds-io/beginningdb-cli/issues',
      },
      homepage: 'https://github.com/iminds-io/beginningdb-cli#readme',
      files: ['dist', 'README.md', 'LICENSE', 'NOTICE'],
      publishConfig: {
        access: 'public',
        registry: 'https://registry.npmjs.org/',
      },
      bin: {
        bgng: './dist/bin/bgng.js',
        bgdb: './dist/bin/bgdb.js',
      },
    });
    expect(Object.keys(manifest.bin).sort()).toEqual(['bgdb', 'bgng']);
    expect(JSON.stringify(manifest)).not.toMatch(/\/Users\/|beginning-tools|source-export/);
  });
});
