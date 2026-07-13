// ABOUTME: DAH OAuth device-flow client for CLI login, token refresh, and revocation.
// ABOUTME: Implements the DAH device→authorize→exchange protocol against the BeginningDB audience.

import { BgngError } from '../../types.js';

export const DAH_DEFAULT_ORIGIN = 'https://auth.darwiniantools.com';
export const DAH_BGDB_CLIENT_ID = 'bgdb-cli';
export const DAH_BGDB_RESOURCE = 'https://storage.darwiniantools.com';
export const DAH_SCOPE = 'openid email offline_access';
export const DAH_REDIRECT_URI = 'http://127.0.0.1:8976/callback';

const ENDPOINTS = {
  deviceCode: '/api/auth/device/code',
  deviceToken: '/api/auth/device/token',
  authorize: '/api/auth/oauth2/authorize',
  token: '/api/auth/oauth2/token',
  revoke: '/api/auth/oauth2/revoke',
} as const;

interface DeviceAuthorization {
  device_code: string;
  user_code: string;
  verification_uri: string;
  verification_uri_complete?: string;
  expires_in: number;
  interval?: number;
}

export interface DahLoginResult {
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
  subject: string;
  email?: string;
}

export interface DahRefreshResult {
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
  subject: string;
  email?: string;
}

export interface DahDeviceCodeInfo {
  userCode: string;
  verificationUri: string;
  verificationUriComplete?: string;
  expiresIn: number;
}

export async function dahLogin(input: {
  origin?: string;
  fetchFn?: typeof fetch;
  pollIntervalMs?: number;
  onDeviceCode?: (info: DahDeviceCodeInfo) => void;
}): Promise<DahLoginResult> {
  const origin = input.origin ?? DAH_DEFAULT_ORIGIN;
  const fetchFn = input.fetchFn ?? fetch;
  const pollIntervalMs = input.pollIntervalMs ?? 5000;

  const deviceAuth = await startDeviceFlow(origin, fetchFn);

  if (input.onDeviceCode) {
    input.onDeviceCode({
      userCode: deviceAuth.user_code,
      verificationUri: deviceAuth.verification_uri,
      verificationUriComplete: deviceAuth.verification_uri_complete,
      expiresIn: deviceAuth.expires_in,
    });
  }

  const sessionBearer = await pollUntilApproved(origin, fetchFn, deviceAuth, pollIntervalMs);

  const pkce = await createPkcePair();

  const code = await jsonAuthorize(origin, fetchFn, sessionBearer, pkce.challenge);

  const bundle = await exchangeCode(origin, fetchFn, code, pkce.verifier);

  return tokenBundleToResult(bundle);
}

export async function dahRefresh(input: {
  origin?: string;
  refreshToken: string;
  fetchFn?: typeof fetch;
}): Promise<DahRefreshResult> {
  const origin = input.origin ?? DAH_DEFAULT_ORIGIN;
  const fetchFn = input.fetchFn ?? fetch;

  const body = await tokenRequest(
    new URL(ENDPOINTS.token, origin),
    {
      grant_type: 'refresh_token',
      client_id: DAH_BGDB_CLIENT_ID,
      refresh_token: input.refreshToken,
      resource: DAH_BGDB_RESOURCE,
    },
    fetchFn,
  );

  return tokenBundleToResult(body);
}

export async function dahRevoke(input: {
  origin?: string;
  refreshToken: string;
  fetchFn?: typeof fetch;
}): Promise<void> {
  const origin = input.origin ?? DAH_DEFAULT_ORIGIN;
  const fetchFn = input.fetchFn ?? fetch;

  const response = await fetchFn(new URL(ENDPOINTS.revoke, origin), {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      accept: 'application/json',
    },
    body: new URLSearchParams({
      token: input.refreshToken,
      client_id: DAH_BGDB_CLIENT_ID,
      token_type_hint: 'refresh_token',
    }).toString(),
  });
  if (!response.ok) {
    throw new BgngError(`DAH token revocation failed (${response.status})`);
  }
}

async function startDeviceFlow(
  origin: string,
  fetchFn: typeof fetch,
): Promise<DeviceAuthorization> {
  const response = await fetchFn(new URL(ENDPOINTS.deviceCode, origin), {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      client_id: DAH_BGDB_CLIENT_ID,
      scope: DAH_SCOPE,
    }),
  });
  const body = (await response.json()) as Record<string, unknown>;
  if (typeof body.device_code !== 'string' || typeof body.user_code !== 'string') {
    throw new BgngError('DAH device authorization failed: missing device_code or user_code');
  }
  return body as unknown as DeviceAuthorization;
}

async function pollUntilApproved(
  origin: string,
  fetchFn: typeof fetch,
  deviceAuth: DeviceAuthorization,
  intervalMs: number,
): Promise<string> {
  const deadline = Date.now() + deviceAuth.expires_in * 1000;

  while (Date.now() < deadline) {
    const response = await fetchFn(new URL(ENDPOINTS.deviceToken, origin), {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
        client_id: DAH_BGDB_CLIENT_ID,
        device_code: deviceAuth.device_code,
      }),
    });
    const body = (await response.json()) as Record<string, unknown>;

    if (typeof body.error === 'string') {
      if (body.error === 'authorization_pending' || body.error === 'slow_down') {
        if (intervalMs > 0) {
          await new Promise(resolve => setTimeout(resolve, intervalMs));
        }
        continue;
      }
      throw new BgngError(`DAH device authorization denied: ${body.error}`);
    }

    const sessionToken =
      typeof body.session_token === 'string'
        ? body.session_token
        : typeof body.access_token === 'string'
          ? body.access_token
          : undefined;
    if (!sessionToken) {
      throw new BgngError('DAH device poll returned no session token');
    }
    return sessionToken;
  }
  throw new BgngError('DAH device authorization timed out');
}

async function jsonAuthorize(
  origin: string,
  fetchFn: typeof fetch,
  sessionBearer: string,
  codeChallenge: string,
): Promise<string> {
  const url = new URL(ENDPOINTS.authorize, origin);
  url.searchParams.set('client_id', DAH_BGDB_CLIENT_ID);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('redirect_uri', DAH_REDIRECT_URI);
  url.searchParams.set('scope', DAH_SCOPE);
  url.searchParams.set('resource', DAH_BGDB_RESOURCE);
  url.searchParams.set('code_challenge', codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');

  const response = await fetchFn(url, {
    method: 'GET',
    headers: {
      authorization: `Bearer ${sessionBearer}`,
      accept: 'application/json',
    },
  });
  const body = (await response.json()) as Record<string, unknown>;

  const code = extractCodeFromBody(body);
  if (!code) {
    throw new BgngError('DAH authorize did not return an authorization code');
  }
  return code;
}

function extractCodeFromBody(body: Record<string, unknown>): string | null {
  if (typeof body.code === 'string') {
    return body.code;
  }
  if (typeof body.url === 'string') {
    try {
      return new URL(body.url).searchParams.get('code');
    } catch {
      return null;
    }
  }
  return null;
}

async function exchangeCode(
  origin: string,
  fetchFn: typeof fetch,
  code: string,
  codeVerifier: string,
): Promise<Record<string, unknown>> {
  return tokenRequest(
    new URL(ENDPOINTS.token, origin),
    {
      grant_type: 'authorization_code',
      code,
      code_verifier: codeVerifier,
      redirect_uri: DAH_REDIRECT_URI,
      client_id: DAH_BGDB_CLIENT_ID,
      resource: DAH_BGDB_RESOURCE,
    },
    fetchFn,
  );
}

async function tokenRequest(
  url: URL,
  body: Record<string, string>,
  fetchFn: typeof fetch,
): Promise<Record<string, unknown>> {
  const response = await fetchFn(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      accept: 'application/json',
    },
    body: new URLSearchParams(body).toString(),
  });
  return (await response.json()) as Record<string, unknown>;
}

function tokenBundleToResult(
  body: Record<string, unknown>,
): DahLoginResult {
  const accessToken = body.access_token;
  if (typeof accessToken !== 'string') {
    throw new BgngError('DAH token response missing access_token');
  }

  const claims = decodeJwtPayload(accessToken);
  const expiresAt =
    typeof claims.exp === 'number'
      ? new Date(claims.exp * 1000).toISOString()
      : new Date(Date.now() + 900_000).toISOString();

  return {
    accessToken,
    refreshToken: typeof body.refresh_token === 'string' ? body.refresh_token : '',
    expiresAt,
    subject: typeof claims.sub === 'string' ? claims.sub : '',
    email: typeof claims.email === 'string' ? claims.email : undefined,
  };
}

function decodeJwtPayload(token: string): Record<string, unknown> {
  const parts = token.split('.');
  if (parts.length < 2) {
    return {};
  }
  try {
    return JSON.parse(Buffer.from(parts[1]!, 'base64url').toString('utf8')) as Record<string, unknown>;
  } catch {
    return {};
  }
}

async function createPkcePair(): Promise<{ verifier: string; challenge: string }> {
  const random = new Uint8Array(32);
  crypto.getRandomValues(random);
  const verifier = base64Url(random);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const challenge = base64Url(new Uint8Array(digest));
  return { verifier, challenge };
}

function base64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
