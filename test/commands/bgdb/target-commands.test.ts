import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { createBgdbCli } from '../../../src/bgdb-cli.js';
import { capture } from '../../helpers/capture.js';

let bgdbHome: string;

beforeEach(() => {
  bgdbHome = path.join(tmpdir(), `bgdb-target-command-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  process.env['BGDB_HOME'] = bgdbHome;
});

afterEach(() => {
  delete process.env['BGDB_HOME'];
  if (existsSync(bgdbHome)) {
    rmSync(bgdbHome, { recursive: true, force: true });
  }
});

describe('bgdb target commands', () => {
  it('creates and selects a target without printing the token', async () => {
    const stdout = capture();
    const exitCode = await createBgdbCli().run(
      [
        'target',
        'create',
        'local',
        '--base-url',
        'http://127.0.0.1:18080/',
        '--tenant-id',
        '42',
        '--token',
        'secret-token',
        '--path-prefix',
        '/workspace',
        '--use',
        '--json',
      ],
      { stdout, stderr: capture() }
    );

    expect(exitCode).toBe(0);
    const created = JSON.parse(stdout.toString());
    expect(created).toMatchObject({
      name: 'local',
      baseUrl: 'http://127.0.0.1:18080',
      tenantId: 42,
      pathPrefix: '/workspace',
      active: true,
      hasToken: true,
    });
    expect(stdout.toString()).not.toContain('secret-token');

    const contextOut = capture();
    expect(await createBgdbCli().run(['context', '--json'], { stdout: contextOut, stderr: capture() })).toBe(0);
    expect(JSON.parse(contextOut.toString())).toMatchObject({
      target: 'local',
      baseUrl: 'http://127.0.0.1:18080',
      tenantId: 42,
      pathPrefix: '/workspace',
      token: 'set',
    });
    expect(contextOut.toString()).not.toContain('secret-token');
  });
});
