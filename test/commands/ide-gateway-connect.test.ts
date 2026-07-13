import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { createCli } from '../../src/cli.js';

let tmpHome: string;

beforeEach(() => {
  tmpHome = path.join(tmpdir(), `bgng-ide-gateway-connect-${Date.now()}`);
  process.env['BGNG_HOME'] = tmpHome;
});

afterEach(() => {
  delete process.env['BGNG_HOME'];
  if (existsSync(tmpHome)) {
    rmSync(tmpHome, { recursive: true, force: true });
  }
});

describe('bgng ide connect gateway mode', () => {
  it('writes a gateway profile with logical root pathPrefix', async () => {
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
        'team-a',
        '--label',
        'Team A',
        '--gateway-url',
        'http://127.0.0.1:8787/',
        '--filesystem-id',
        'fs-1',
      ],
      { stdout, stderr }
    );

    expect(exitCode).toBe(0);
    expect(JSON.parse(stdout.toString())).toEqual({
      id: 'team-a',
      label: 'Team A',
      mode: 'beginningdb.gateway',
      gatewayUrl: 'http://127.0.0.1:8787',
      workspaceId: 'fs-1',
      filesystemId: 'fs-1',
      pathPrefix: '/',
    });
    expect(stderr.toString()).toBe('');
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
