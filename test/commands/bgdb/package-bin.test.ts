import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

describe('bgdb package binary contract', () => {
  it('publishes bgdb as the canonical database binary without bgng-db', () => {
    const packageJson = JSON.parse(readFileSync(path.join(process.cwd(), 'package.json'), 'utf8'));

    expect(packageJson.bin.bgdb).toBe('./dist/bin/bgdb.js');
    expect(packageJson.bin).not.toHaveProperty('bgng-db');
  });
});
