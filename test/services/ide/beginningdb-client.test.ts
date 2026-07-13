import { describe, expect, it, vi } from 'vitest';
import { beginningDbRequest, joinBaseUrlAndPath } from '../../../src/services/ide/beginningdb-client.js';

describe('joinBaseUrlAndPath', () => {
  it('joins a base URL and path without duplicating slashes', () => {
    expect(joinBaseUrlAndPath('http://127.0.0.1:18080/', '/healthz')).toBe('http://127.0.0.1:18080/healthz');
    expect(joinBaseUrlAndPath('http://127.0.0.1:18080', 'healthz')).toBe('http://127.0.0.1:18080/healthz');
  });
});

describe('beginningDbRequest', () => {
  it('sends tenant and authorization headers when provided', async () => {
    const fetchFn = vi.fn().mockResolvedValue(
      new Response('ok', {
        status: 200,
      })
    );

    await beginningDbRequest(
      {
        baseUrl: 'http://127.0.0.1:18080',
        tenantId: 7,
        token: 'secret-token',
        path: '/v1/stat/.bgdb-vfs/filesystems/fs-1',
      },
      { fetchFn }
    );

    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = fetchFn.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://127.0.0.1:18080/v1/stat/.bgdb-vfs/filesystems/fs-1');
    const headers = new Headers(init.headers);
    expect(headers.get('x-tenant-id')).toBe('7');
    expect(headers.get('authorization')).toBe('Bearer secret-token');
  });
});

