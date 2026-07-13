import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { createCli } from '../../src/cli.js';
import {
  S3KeysCreateCommand,
  S3KeysListCommand,
  S3KeysRevokeCommand,
  S3KeysRotateCommand,
  S3SessionsAbortCommand,
  S3SessionsListCommand,
} from '../../src/commands/index.js';

let tmpHome: string;

beforeEach(() => {
  tmpHome = path.join(tmpdir(), `bgng-s3-${Date.now()}`);
  process.env['BGNG_HOME'] = tmpHome;
  process.env['BGDB_S3_ADAPTER_URL'] = 'http://127.0.0.1:9001';
  process.env['BGDB_S3_ADAPTER_ADMIN_TOKEN'] = 'admin-token';
});

afterEach(() => {
  delete process.env['BGNG_HOME'];
  delete process.env['BGDB_S3_ADAPTER_URL'];
  delete process.env['BGDB_S3_ADAPTER_ADMIN_TOKEN'];
  vi.restoreAllMocks();
  if (existsSync(tmpHome)) {
    rmSync(tmpHome, { recursive: true, force: true });
  }
});

describe('bgng s3 command registration', () => {
  it('registers key and session commands', () => {
    expect(createCli().process(['s3', 'keys', 'create', '--label', 'test', '--bgdb-bearer', 'token'])).toBeInstanceOf(S3KeysCreateCommand);
    expect(createCli().process(['s3', 'keys', 'list'])).toBeInstanceOf(S3KeysListCommand);
    expect(createCli().process(['s3', 'keys', 'revoke', 'AKIA123'])).toBeInstanceOf(S3KeysRevokeCommand);
    expect(createCli().process(['s3', 'keys', 'rotate', 'AKIA123'])).toBeInstanceOf(S3KeysRotateCommand);
    expect(createCli().process(['s3', 'sessions', 'list'])).toBeInstanceOf(S3SessionsListCommand);
    expect(createCli().process(['s3', 'sessions', 'abort', 'upload-1'])).toBeInstanceOf(S3SessionsAbortCommand);
  });
});

describe('bgng s3 admin requests', () => {
  it('creates keys against the configured adapter admin endpoint', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          access_key_id: 'AKIATEST',
          secret_access_key: 'secret',
          label: 'test',
          bucket_constraint: '42-main',
          created_at: 1,
        }),
        { status: 200 }
      )
    );

    const stdout = capture();
    const exitCode = await createCli().run(
      ['s3', 'keys', 'create', '--label', 'test', '--bgdb-bearer', 'token', '--bucket-constraint', '42-main', '--json'],
      { stdout, stderr: capture() }
    );

    expect(exitCode).toBe(0);
    expect(JSON.parse(stdout.toString()).access_key_id).toBe('AKIATEST');
    expect(fetchMock).toHaveBeenCalledWith(
      new URL('/admin/s3-keys', 'http://127.0.0.1:9001/'),
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ authorization: 'Bearer admin-token' }),
      })
    );
    const request = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(JSON.parse(String(request.body))).toMatchObject({
      label: 'test',
      bgdb_bearer: 'token',
      bucket_constraint: '42-main',
    });
  });

  it('lists sessions and aborts a selected session', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            {
              upload_id: 'upload-1',
              bucket: '42-main',
              object_key: 'large.bin',
              state: 'initiated',
              parts: [],
            },
          ]),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    const listOut = capture();
    expect(
      await createCli().run(['s3', 'sessions', 'list', '--json'], {
        stdout: listOut,
        stderr: capture(),
      })
    ).toBe(0);
    expect(JSON.parse(listOut.toString())[0].upload_id).toBe('upload-1');

    const abortOut = capture();
    expect(
      await createCli().run(['s3', 'sessions', 'abort', 'upload-1'], {
        stdout: abortOut,
        stderr: capture(),
      })
    ).toBe(0);
    expect(abortOut.toString()).toContain('upload-1');
    expect(fetchMock.mock.calls[1]?.[0]).toEqual(
      new URL('/admin/multipart-sessions/upload-1', 'http://127.0.0.1:9001/')
    );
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
