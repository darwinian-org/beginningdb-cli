import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { createBgdbCli } from '../../../src/bgdb-cli.js';
import { createBgdbTarget, setActiveBgdbTargetName } from '../../../src/services/bgdb/target-store.js';
import { capture } from '../../helpers/capture.js';

let bgdbHome: string;

beforeEach(() => {
  bgdbHome = path.join(tmpdir(), `bgdb-admin-authz-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  process.env['BGDB_HOME'] = bgdbHome;
  createBgdbTarget({
    name: 'local',
    baseUrl: 'http://127.0.0.1:18080',
    tenantId: 7,
    token: 'secret-token',
  });
  setActiveBgdbTargetName('local');
});

afterEach(() => {
  delete process.env['BGDB_HOME'];
  vi.restoreAllMocks();
  if (existsSync(bgdbHome)) {
    rmSync(bgdbHome, { recursive: true, force: true });
  }
});

describe('bgdb admin and api requests', () => {
  it('constructs admin tenant usage requests', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ tenant_id: 7, storage_bytes: 12 }), { status: 200 })
    );

    const stdout = capture();
    expect(await createBgdbCli().run(['admin', 'tenant', 'usage', '7', '--json'], { stdout, stderr: capture() })).toBe(0);

    expect(JSON.parse(stdout.toString())).toMatchObject({ tenant_id: 7 });
    expect(fetchMock.mock.calls[0]?.[0]).toBe('http://127.0.0.1:18080/v1/admin/tenants/7/usage');
    expect((fetchMock.mock.calls[0]?.[1]?.headers as Headers).get('authorization')).toBe('Bearer secret-token');
  });

  it('refuses unsafe api calls without --yes', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(null, { status: 204 }));
    const stderr = capture();

    expect(await createBgdbCli().run(['api', 'call', 'DELETE', '/v1/fs/docs/readme.txt'], { stdout: capture(), stderr })).toBe(1);

    expect(stderr.toString()).toContain('Refusing unsafe API call without --yes');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('constructs safe api calls', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(JSON.stringify({ version: 'test' }), { status: 200 }));
    const stdout = capture();

    expect(await createBgdbCli().run(['api', 'call', 'GET', '/v1/admin/version', '--json'], { stdout, stderr: capture() })).toBe(0);

    expect(JSON.parse(stdout.toString())).toMatchObject({ status: 200, body: { version: 'test' } });
    expect(fetchMock.mock.calls[0]?.[0]).toBe('http://127.0.0.1:18080/v1/admin/version');
  });

  it('lists the hard-cut product ReBAC route contract', async () => {
    const stdout = capture();

    expect(await createBgdbCli().run(['api', 'spec', '--json'], { stdout, stderr: capture() })).toBe(0);

    const routes = JSON.parse(stdout.toString()).routes;
    expect(routes).toContainEqual(
      expect.objectContaining({ method: 'GET', path: '/v1/identities/{type}/{id}' })
    );
    expect(routes).toContainEqual(
      expect.objectContaining({ method: 'DELETE', path: '/v1/authz/grants/{grant_id}' })
    );
    expect(routes).toContainEqual(
      expect.objectContaining({ method: 'GET', path: '/v1/admin/authz/schema' })
    );
    expect(routes).toContainEqual(
      expect.objectContaining({ method: 'POST', path: '/v1/admin/authz/reconcile' })
    );
  });
});

describe('bgdb product ReBAC request construction', () => {
  it('constructs authz check requests with public selectors', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(JSON.stringify({ allowed: true }), { status: 200 }));
    const stdout = capture();

    expect(
      await createBgdbCli().run(['authz', 'check', 'user:alice', 'view', 'path:/docs/readme.txt', '--json'], {
        stdout,
        stderr: capture(),
      })
    ).toBe(0);

    expect(JSON.parse(stdout.toString())).toMatchObject({ allowed: true });
    expect(fetchMock.mock.calls[0]?.[0]).toBe('http://127.0.0.1:18080/v1/authz/check');
    expect(JSON.parse(String((fetchMock.mock.calls[0]?.[1] as RequestInit).body))).toMatchObject({
      subject: 'user:alice',
      permission: 'view',
      resource: 'path:/docs/readme.txt',
    });
  });

  it('constructs authz check-batch requests from repeated checks', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ results: [{ allowed: true }], limit: 100 }), { status: 200 })
    );
    const stdout = capture();

    expect(
      await createBgdbCli().run(
        [
          'authz',
          'check-batch',
          'user:alice',
          '--check',
          'view:file:1:42',
          '--check',
          'edit:file:1:42',
          '--json',
        ],
        { stdout, stderr: capture() }
      )
    ).toBe(0);

    expect(JSON.parse(stdout.toString())).toMatchObject({ limit: 100 });
    expect(fetchMock.mock.calls[0]?.[0]).toBe('http://127.0.0.1:18080/v1/authz/check-batch');
    expect((fetchMock.mock.calls[0]?.[1] as RequestInit).method).toBe('POST');
    expect(JSON.parse(String((fetchMock.mock.calls[0]?.[1] as RequestInit).body))).toEqual({
      subject: 'user:alice',
      checks: [
        { permission: 'view', resource: 'file:1:42' },
        { permission: 'edit', resource: 'file:1:42' },
      ],
    });
  });

  it('constructs authz check-batch requests from JSON checks', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ results: [{ allowed: true }], limit: 100 }), { status: 200 })
    );

    expect(
      await createBgdbCli().run(
        [
          'authz',
          'check-batch',
          'user:alice',
          '--checks-json',
          '[{"permission":"view","resource":"file:1:42"}]',
          '--json',
        ],
        { stdout: capture(), stderr: capture() }
      )
    ).toBe(0);

    expect(JSON.parse(String((fetchMock.mock.calls[0]?.[1] as RequestInit).body))).toEqual({
      subject: 'user:alice',
      checks: [{ permission: 'view', resource: 'file:1:42' }],
    });
  });

  it('rejects malformed authz check-batch input before sending requests', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('{}', { status: 200 }));
    const stderr = capture();

    expect(
      await createBgdbCli().run(['authz', 'check-batch', 'user:alice'], {
        stdout: capture(),
        stderr,
      })
    ).toBe(1);
    expect(stderr.toString()).toContain('Provide at least one --check or --checks-json');

    const bothStderr = capture();
    expect(
      await createBgdbCli().run(
        ['authz', 'check-batch', 'user:alice', '--check', 'view:file:1:42', '--checks-json', '[]'],
        { stdout: capture(), stderr: bothStderr }
      )
    ).toBe(1);
    expect(bothStderr.toString()).toContain('Use either --check or --checks-json');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses share revocation without --yes', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(null, { status: 204 }));
    const stderr = capture();

    expect(
      await createBgdbCli().run(
        ['share', 'revoke', 'path:/docs/readme.txt', '--from', 'user:alice', '--permission', 'view'],
        { stdout: capture(), stderr }
      )
    ).toBe(1);

    expect(stderr.toString()).toContain('Refusing to revoke share without --yes');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('constructs identity and link lifecycle requests without public agent terminology', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 'service:ci' }), { status: 201 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ identity: 'service:ci' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ identity: 'service:ci', grants: [] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 'link-1' }), { status: 201 }));

    const identityOut = capture();
    expect(
      await createBgdbCli().run(['identity', 'create', 'service', 'ci', '--json'], {
        stdout: identityOut,
        stderr: capture(),
      })
    ).toBe(0);
    expect(identityOut.toString()).not.toContain('agent');
    expect(JSON.parse(String((fetchMock.mock.calls[0]?.[1] as RequestInit).body))).toEqual({
      type: 'service',
      id: 'ci',
    });

    expect(
      await createBgdbCli().run(['identity', 'show', 'service:ci', '--json'], {
        stdout: capture(),
        stderr: capture(),
      })
    ).toBe(0);
    expect(fetchMock.mock.calls[1]?.[0]).toBe('http://127.0.0.1:18080/v1/identities/service/ci');

    expect(
      await createBgdbCli().run(['identity', 'lineage', 'service:ci', '--json'], {
        stdout: capture(),
        stderr: capture(),
      })
    ).toBe(0);
    expect(fetchMock.mock.calls[2]?.[0]).toBe('http://127.0.0.1:18080/v1/identities/service/ci/lineage');

    const linkOut = capture();
    expect(
      await createBgdbCli().run(['link', 'create', 'path:/docs/readme.txt', '--permission', 'view', '--json'], {
        stdout: linkOut,
        stderr: capture(),
      })
    ).toBe(0);
    expect(linkOut.toString()).not.toContain('agent');
    expect(fetchMock.mock.calls[3]?.[0]).toBe('http://127.0.0.1:18080/v1/links');
  });
});
