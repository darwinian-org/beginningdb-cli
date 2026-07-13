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
      verification_uri: 'https://auth.darwiniantools.com/device',
      verification_uri_complete: 'https://auth.darwiniantools.com/device?user_code=ABCD-1234',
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
  const origin = 'https://auth.darwiniantools.com';
  const claims = {
    iss: 'https://auth.darwiniantools.com/api/auth',
    sub: 'dah-user-sub-001',
    aud: 'https://storage.darwiniantools.com',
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
    expect(authorizeCall[0].toString()).toContain('resource=');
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
      verificationUri: 'https://auth.darwiniantools.com/device',
      verificationUriComplete: 'https://auth.darwiniantools.com/device?user_code=ABCD-1234',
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
    expect(DAH_BGDB_RESOURCE).toBe('https://storage.darwiniantools.com');
    expect(DAH_DEFAULT_ORIGIN).toBe('https://auth.darwiniantools.com');
  });
});
