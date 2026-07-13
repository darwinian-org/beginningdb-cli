import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { existsSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { runBgng } from './helpers/bgng.js';

let bgngHome: string;
let server: Server | undefined;

beforeEach(() => {
  bgngHome = path.join(tmpdir(), `bgng-gateway-worker-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
});

afterEach(async () => {
  if (server) {
    await new Promise<void>((resolve, reject) => {
      server?.close(error => {
        if (error) {
          reject(error);
          return;
        }
        resolve();
      });
    });
    server = undefined;
  }
  if (existsSync(bgngHome)) {
    rmSync(bgngHome, { recursive: true, force: true });
  }
});

describe('bgng gateway-worker manual-token gateway integration', () => {
  it('stores manual-token auth and probes the gateway for diagnostics', async () => {
    const calls: Array<{ path: string; auth?: string; body?: Record<string, unknown> }> = [];
    const gateway = await startGatewayWorkerStub(calls);

    const connect = await runBgng(
      [
        'ide',
        'connect',
        '--json',
        '--mode',
        'beginningdb.gateway',
        '--id',
        'team-manual',
        '--label',
        'Team Manual',
        '--gateway-url',
        gateway.baseUrl,
        '--filesystem-id',
        'fs-manual',
      ],
      { BGNG_HOME: bgngHome }
    );
    expect(connect.exitCode).toBe(0);

    const login = await runBgng(
      ['ide', 'login', '--profile', 'team-manual', '--token', 'manual-access-token'],
      { BGNG_HOME: bgngHome }
    );
    expect(login.exitCode).toBe(0);

    const resolved = await runBgng(['ide', 'profiles', 'resolve', 'team-manual', '--json'], {
      BGNG_HOME: bgngHome,
    });
    expect(resolved.exitCode).toBe(0);
    expect(JSON.parse(resolved.stdout)).toMatchObject({
      id: 'team-manual',
      mode: 'beginningdb.gateway',
      gatewayUrl: gateway.baseUrl,
      filesystemId: 'fs-manual',
      auth: {
        kind: 'gateway-token',
        token: 'manual-access-token',
        canRefresh: false,
        sessionKind: 'manual-token',
      },
    });

    const doctor = await runBgng(['ide', 'doctor', '--json'], { BGNG_HOME: bgngHome });
    expect(doctor.exitCode).toBe(0);
    expect(calls.some(call => call.path === '/v1/storage/stat')).toBe(true);
  });
});

async function startGatewayWorkerStub(calls: Array<{ path: string; auth?: string; body?: Record<string, unknown> }>) {
  const port = await findFreePort();
  server = createServer(async (request, response) => {
    const url = new URL(request.url ?? '/', `http://127.0.0.1:${port}`);
    const body = await readJsonBody(request);
    calls.push({
      path: url.pathname,
      auth: request.headers.authorization,
      body,
    });

    if (url.pathname === '/v1/health') {
      writeJson(response, 200, { ok: true });
      return;
    }
    if (url.pathname === '/v1/storage/stat') {
      writeJson(response, 200, { path: '/', kind: 'dir', size: 0 });
      return;
    }

    writeJson(response, 404, { error: 'not found' });
  });

  await new Promise<void>((resolve, reject) => {
    server!.listen(port, '127.0.0.1', () => resolve());
    server!.on('error', reject);
  });

  return { baseUrl: `http://127.0.0.1:${port}` };
}

async function readJsonBody(request: import('node:http').IncomingMessage): Promise<Record<string, unknown> | undefined> {
  const chunks: Uint8Array[] = [];
  for await (const chunk of request) {
    chunks.push(typeof chunk === 'string' ? new TextEncoder().encode(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) {
    return undefined;
  }
  return JSON.parse(raw) as Record<string, unknown>;
}

function writeJson(response: import('node:http').ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, { 'content-type': 'application/json' });
  response.end(JSON.stringify(body));
}

async function findFreePort(): Promise<number> {
  return await new Promise<number>((resolve, reject) => {
    const listener = net.createServer();
    listener.listen(0, '127.0.0.1', () => {
      const address = listener.address();
      if (!address || typeof address === 'string') {
        listener.close();
        reject(new Error('Unable to determine a free port'));
        return;
      }
      const port = address.port;
      listener.close(error => {
        if (error) {
          reject(error);
          return;
        }
        resolve(port);
      });
    });
    listener.on('error', reject);
  });
}
