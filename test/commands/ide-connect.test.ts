import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { createCli } from '../../src/cli.js';

let tmpHome: string;

beforeEach(() => {
  tmpHome = path.join(tmpdir(), `bgng-ide-connect-${Date.now()}`);
  process.env['BGNG_HOME'] = tmpHome;
});

afterEach(() => {
  delete process.env['BGNG_HOME'];
  if (existsSync(tmpHome)) {
    rmSync(tmpHome, { recursive: true, force: true });
  }
});

describe('bgng ide connect', () => {
  it('writes a direct BeginningDB profile and prints resolved JSON', async () => {
    const stdout = capture();
    const stderr = capture();

    const exitCode = await createCli().run(
      [
        'ide',
        'connect',
        '--json',
        '--mode',
        'beginningdb.direct',
        '--id',
        'local',
        '--label',
        'Local',
        '--base-url',
        'http://127.0.0.1:18080/',
        '--tenant-id',
        '1',
        '--workspace-id',
        'ide-smoke',
      ],
      { stdout, stderr }
    );

    expect(exitCode).toBe(0);
    expect(JSON.parse(stdout.toString())).toEqual({
      id: 'local',
      label: 'Local',
      mode: 'beginningdb.direct',
      baseUrl: 'http://127.0.0.1:18080',
      tenantId: 1,
      workspaceId: 'ide-smoke',
      filesystemId: 'ide-smoke',
      pathPrefix: '/.bgdb-vfs/filesystems/ide-smoke',
    });
    expect(stderr.toString()).toBe('');
  });

  it('rejects mismatched workspace and filesystem selectors', async () => {
    const stdout = capture();
    const stderr = capture();

    const exitCode = await createCli().run(
      [
        'ide',
        'connect',
        '--json',
        '--mode',
        'beginningdb.gateway',
        '--id',
        'docs',
        '--label',
        'Docs',
        '--gateway-url',
        'https://gateway.example.com/',
        '--workspace-id',
        'fs_docs',
        '--filesystem-id',
        'fs_code',
      ],
      { stdout, stderr }
    );

    expect(exitCode).toBe(1);
    expect(stdout.toString()).toBe('');
    expect(stderr.toString()).toMatch(/workspaceId and filesystemId must match/);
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
