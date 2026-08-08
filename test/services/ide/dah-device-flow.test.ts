import { describe, expect, it, vi } from 'vitest';

import {
  dahLogin,
  dahRefresh,
  dahRevoke,
  DAH_BGDB_CLIENT_ID,
  DAH_BGDB_RESOURCE,
  DAH_DEFAULT_ORIGIN,
} from '../../../src/services/ide/dah-device-flow.js';

function makeJwt(claims: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'EdDSA', kid: 'test-kid' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  return `${header}.${payload}.fake-signature`;
}

function deviceCodeResponse() {
  return new Response(
    JSON.stringify({
      device_code: 'device-code-123',
      user_code: 'ABCD-1234',
      verification_uri: 'https://auth-staging-main.darwinian.dev/device',
      verification_uri_complete: 'https://auth-staging-main.darwinian.dev/device?user_code=ABCD-1234',
      expires_in: 600,
      interval: 5,
    }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  );
}

function pendingPollResponse() {
  return new Response(
    JSON.stringify({ error: 'authorization_pending' }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  );
}

function approvedPollResponse() {
  return new Response(
    JSON.stringify({ session_token: 'opaque-device-session-bearer' }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  );
}

function authorizeCodeResponse() {
  return new Response(
    JSON.stringify({ code: 'auth-code-xyz' }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  );
}

function tokenExchangeResponse(claims: Record<string, unknown>) {
  const jwt = makeJwt(claims);
  return new Response(
    new URLSearchParams({}).toString(), // not used; body is JSON
    { status: 200, headers: { 'content-type': 'application/json' } },
  );
}

function jwtTokenResponse(claims: Record<string, unknown>) {
  const jwt = makeJwt(claims);
  return new Response(
    JSON.stringify({
      access_token: jwt,
      refresh_token: 'dah-refresh-token-001',
      expires_in: 900,
    }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  );
}

describe('DAH device-flow service', () => {
  const origin = 'https://auth-staging-main.darwinian.dev';
  const claims = {
    iss: 'https://auth-staging-main.darwinian.dev/api/auth',
    sub: 'dah-user-sub-001',
    aud: 'https://storage.darwinian.dev',
    exp: Math.floor(Date.now() / 1000) + 900,
    iat: Math.floor(Date.now() / 1000),
    email: 'test@example.com',
  };

  it('runs the full device login flow: start → poll (pending) → poll (approved) → exchange', async () => {
    const fetchFn = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(deviceCodeResponse())
      .mockResolvedValueOnce(pendingPollResponse())
      .mockResolvedValueOnce(approvedPollResponse())
      .mockResolvedValueOnce(authorizeCodeResponse())
      .mockResolvedValueOnce(jwtTokenResponse(claims));

    const result = await dahLogin({ origin, fetchFn, pollIntervalMs: 0 });

    expect(result.accessToken).toContain('.');
    expect(result.refreshToken).toBe('dah-refresh-token-001');
    expect(result.subject).toBe('dah-user-sub-001');
    expect(result.email).toBe('test@example.com');
    expect(result.expiresAt).toBeDefined();

    expect(fetchFn).toHaveBeenCalledTimes(5);

    const deviceCodeCall = fetchFn.mock.calls[0]!;
    expect(deviceCodeCall[0].toString()).toContain('/api/auth/device/code');
    expect(deviceCodeCall[1]?.headers).toMatchObject({ 'content-type': 'application/json' });

    const pollCall = fetchFn.mock.calls[1]!;
    expect(pollCall[0].toString()).toContain('/api/auth/device/token');

    const authorizeCall = fetchFn.mock.calls[3]!;
    expect(authorizeCall[0].toString()).toContain('/api/auth/oauth2/authorize');
    expect(new URL(authorizeCall[0].toString()).searchParams.get('resource')).toBe(
      'https://storage.darwinian.dev',
    );
    expect(authorizeCall[1]?.headers).toMatchObject({
      authorization: 'Bearer opaque-device-session-bearer',
    });

    const exchangeCall = fetchFn.mock.calls[4]!;
    expect(exchangeCall[0].toString()).toContain('/api/auth/oauth2/token');
    expect(exchangeCall[1]?.headers).toMatchObject({
      'content-type': 'application/x-www-form-urlencoded',
    });
  });

  it('returns the device authorization for CLI display', async () => {
    const fetchFn = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(deviceCodeResponse())
      .mockResolvedValueOnce(approvedPollResponse())
      .mockResolvedValueOnce(authorizeCodeResponse())
      .mockResolvedValueOnce(jwtTokenResponse(claims));

    const onDeviceCode = vi.fn();

    await dahLogin({ origin, fetchFn, pollIntervalMs: 0, onDeviceCode });

    expect(onDeviceCode).toHaveBeenCalledWith({
      userCode: 'ABCD-1234',
      verificationUri: 'https://auth-staging-main.darwinian.dev/device',
      verificationUriComplete: 'https://auth-staging-main.darwinian.dev/device?user_code=ABCD-1234',
      expiresIn: 600,
    });
  });

  it('refreshes a DAH token', async () => {
    const refreshedClaims = { ...claims, exp: Math.floor(Date.now() / 1000) + 1800 };
    const fetchFn = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(jwtTokenResponse(refreshedClaims));

    const result = await dahRefresh({
      origin,
      refreshToken: 'dah-refresh-token-001',
      fetchFn,
    });

    expect(result.accessToken).toContain('.');
    expect(result.refreshToken).toBe('dah-refresh-token-001');

    const call = fetchFn.mock.calls[0]!;
    expect(call[0].toString()).toContain('/api/auth/oauth2/token');
    const body = call[1]?.body as string;
    expect(body).toContain('grant_type=refresh_token');
    expect(body).toContain(`client_id=${DAH_BGDB_CLIENT_ID}`);
    expect(body).toContain(`resource=${encodeURIComponent(DAH_BGDB_RESOURCE)}`);
  });

  it('revokes a DAH refresh token', async () => {
    const fetchFn = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(new Response(null, { status: 200 }));

    await dahRevoke({
      origin,
      refreshToken: 'dah-refresh-token-001',
      fetchFn,
    });

    const call = fetchFn.mock.calls[0]!;
    expect(call[0].toString()).toContain('/api/auth/oauth2/revoke');
    const body = call[1]?.body as string;
    expect(body).toContain('token=dah-refresh-token-001');
    expect(body).toContain('token_type_hint=refresh_token');
  });

  it('exports correct DAH constants', () => {
    expect(DAH_BGDB_CLIENT_ID).toBe('bgdb-cli');
    expect(DAH_BGDB_RESOURCE).toBe('https://storage.darwinian.dev');
    expect(DAH_DEFAULT_ORIGIN).toBe('https://auth-staging-main.darwinian.dev');
  });
});

function oauthErrorResponse(status: number, error: string, description?: string) {
  return new Response(
    JSON.stringify({ error, ...(description === undefined ? {} : { error_description: description }) }),
    { status, headers: { 'content-type': 'application/json' } },
  );
}

describe('DAH audience and client overrides', () => {
  const origin = 'https://auth-staging-main.darwinian.dev';
  const claims = {
    sub: 'dah-user-sub-001',
    exp: Math.floor(Date.now() / 1000) + 900,
    email: 'test@example.com',
  };

  it('sends an overridden resource to authorize and token exchange', async () => {
    const fetchFn = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(deviceCodeResponse())
      .mockResolvedValueOnce(approvedPollResponse())
      .mockResolvedValueOnce(authorizeCodeResponse())
      .mockResolvedValueOnce(jwtTokenResponse(claims));

    await dahLogin({
      origin,
      fetchFn,
      pollIntervalMs: 0,
      resource: 'https://storage.example.test',
    });

    const authorizeUrl = new URL(fetchFn.mock.calls[2]![0].toString());
    expect(authorizeUrl.searchParams.get('resource')).toBe('https://storage.example.test');

    const exchangeBody = fetchFn.mock.calls[3]![1]?.body as string;
    expect(new URLSearchParams(exchangeBody).get('resource')).toBe('https://storage.example.test');
  });

  it('sends an overridden client id to every endpoint in the login flow', async () => {
    const fetchFn = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(deviceCodeResponse())
      .mockResolvedValueOnce(approvedPollResponse())
      .mockResolvedValueOnce(authorizeCodeResponse())
      .mockResolvedValueOnce(jwtTokenResponse(claims));

    await dahLogin({ origin, fetchFn, pollIntervalMs: 0, clientId: 'custom-cli' });

    expect(JSON.parse(fetchFn.mock.calls[0]![1]?.body as string).client_id).toBe('custom-cli');
    expect(JSON.parse(fetchFn.mock.calls[1]![1]?.body as string).client_id).toBe('custom-cli');
    expect(new URL(fetchFn.mock.calls[2]![0].toString()).searchParams.get('client_id')).toBe('custom-cli');
    expect(new URLSearchParams(fetchFn.mock.calls[3]![1]?.body as string).get('client_id')).toBe('custom-cli');
  });

  it('honours resource and client id overrides on refresh', async () => {
    const fetchFn = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(jwtTokenResponse(claims));

    await dahRefresh({
      origin,
      refreshToken: 'dah-refresh-token-001',
      fetchFn,
      resource: 'https://storage.example.test',
      clientId: 'custom-cli',
    });

    const body = new URLSearchParams(fetchFn.mock.calls[0]![1]?.body as string);
    expect(body.get('resource')).toBe('https://storage.example.test');
    expect(body.get('client_id')).toBe('custom-cli');
  });

  it('honours a client id override on revoke', async () => {
    const fetchFn = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(new Response(null, { status: 200 }));

    await dahRevoke({
      origin,
      refreshToken: 'dah-refresh-token-001',
      fetchFn,
      clientId: 'custom-cli',
    });

    const body = new URLSearchParams(fetchFn.mock.calls[0]![1]?.body as string);
    expect(body.get('client_id')).toBe('custom-cli');
  });

  it('defaults to the shipped audience when no override is given', async () => {
    const fetchFn = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(jwtTokenResponse(claims));

    await dahRefresh({ origin, refreshToken: 'r', fetchFn });

    expect(new URLSearchParams(fetchFn.mock.calls[0]![1]?.body as string).get('resource')).toBe(
      'https://storage.darwinian.dev',
    );
  });
});

describe('DAH error surfacing', () => {
  const origin = 'https://auth-staging-main.darwinian.dev';

  it('reports the audience rejection DAH actually returned, not a missing-field error', async () => {
    const fetchFn = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(
        oauthErrorResponse(400, 'invalid_target', 'Client is not allowed to request this resource'),
      );

    const error = await dahRefresh({ origin, refreshToken: 'r', fetchFn }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(Error);
    const message = (error as Error).message;
    expect(message).toContain('invalid_target');
    expect(message).toContain('Client is not allowed to request this resource');
    expect(message).not.toContain('missing access_token');
  });

  it('surfaces a token error during code exchange', async () => {
    const fetchFn = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(deviceCodeResponse())
      .mockResolvedValueOnce(approvedPollResponse())
      .mockResolvedValueOnce(authorizeCodeResponse())
      .mockResolvedValueOnce(oauthErrorResponse(400, 'invalid_grant', 'code expired'));

    const error = await dahLogin({ origin, fetchFn, pollIntervalMs: 0 }).catch((e: unknown) => e);

    expect((error as Error).message).toContain('invalid_grant');
    expect((error as Error).message).toContain('code expired');
  });

  it('surfaces a device authorization error instead of a missing-field error', async () => {
    const fetchFn = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(oauthErrorResponse(401, 'invalid_client', 'Unknown client bgdb-cli'));

    const error = await dahLogin({ origin, fetchFn, pollIntervalMs: 0 }).catch((e: unknown) => e);

    const message = (error as Error).message;
    expect(message).toContain('invalid_client');
    expect(message).toContain('Unknown client bgdb-cli');
    expect(message).not.toContain('missing device_code');
  });

  it('still reports missing access_token when the response is 200 but malformed', async () => {
    const fetchFn = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ token_type: 'Bearer' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );

    const error = await dahRefresh({ origin, refreshToken: 'r', fetchFn }).catch((e: unknown) => e);

    expect((error as Error).message).toContain('missing access_token');
  });
});
