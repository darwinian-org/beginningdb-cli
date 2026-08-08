// ABOUTME: DAH OAuth device-flow client for CLI login, token refresh, and revocation.
// ABOUTME: Implements the DAH device→authorize→exchange protocol against the BeginningDB audience.

import { BgngError } from '../../types.js';

export const DAH_DEFAULT_ORIGIN = 'https://auth-staging-main.darwinian.dev';
export const DAH_BGDB_CLIENT_ID = 'bgdb-cli';
export const DAH_BGDB_RESOURCE = 'https://storage.darwinian.dev';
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

/** Endpoint identity for one DAH conversation: where to talk, as whom, for which audience. */
interface DahClient {
  origin: string;
  clientId: string;
  resource: string;
  fetchFn: typeof fetch;
}

export interface DahClientOverrides {
  origin?: string;
  clientId?: string;
  resource?: string;
  fetchFn?: typeof fetch;
}

function resolveClient(overrides: DahClientOverrides): DahClient {
  return {
    origin: overrides.origin ?? DAH_DEFAULT_ORIGIN,
    clientId: overrides.clientId ?? DAH_BGDB_CLIENT_ID,
    resource: overrides.resource ?? DAH_BGDB_RESOURCE,
    fetchFn: overrides.fetchFn ?? fetch,
  };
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

export async function dahLogin(
  input: DahClientOverrides & {
    pollIntervalMs?: number;
    onDeviceCode?: (info: DahDeviceCodeInfo) => void;
  },
): Promise<DahLoginResult> {
  const client = resolveClient(input);
  const pollIntervalMs = input.pollIntervalMs ?? 5000;

  const deviceAuth = await startDeviceFlow(client);

  if (input.onDeviceCode) {
    input.onDeviceCode({
      userCode: deviceAuth.user_code,
      verificationUri: deviceAuth.verification_uri,
      verificationUriComplete: deviceAuth.verification_uri_complete,
      expiresIn: deviceAuth.expires_in,
    });
  }

  const sessionBearer = await pollUntilApproved(client, deviceAuth, pollIntervalMs);

  const pkce = await createPkcePair();

  const code = await jsonAuthorize(client, sessionBearer, pkce.challenge);

  const bundle = await exchangeCode(client, code, pkce.verifier);

  return tokenBundleToResult(bundle);
}

export async function dahRefresh(
  input: DahClientOverrides & { refreshToken: string },
): Promise<DahRefreshResult> {
  const client = resolveClient(input);

  const body = await tokenRequest(client, new URL(ENDPOINTS.token, client.origin), {
    grant_type: 'refresh_token',
    client_id: client.clientId,
    refresh_token: input.refreshToken,
    resource: client.resource,
  });

  return tokenBundleToResult(body);
}

export async function dahRevoke(
  input: DahClientOverrides & { refreshToken: string },
): Promise<void> {
  const client = resolveClient(input);

  const response = await client.fetchFn(new URL(ENDPOINTS.revoke, client.origin), {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      accept: 'application/json',
    },
    body: new URLSearchParams({
      token: input.refreshToken,
      client_id: client.clientId,
      token_type_hint: 'refresh_token',
    }).toString(),
  });
  if (!response.ok) {
    throw new BgngError(`DAH token revocation failed (${response.status})`);
  }
}

async function startDeviceFlow(client: DahClient): Promise<DeviceAuthorization> {
  const response = await client.fetchFn(new URL(ENDPOINTS.deviceCode, client.origin), {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      client_id: client.clientId,
      scope: DAH_SCOPE,
    }),
  });
  const body = await readBody(response);
  if (!response.ok) {
    throw new BgngError(failureMessage('DAH device authorization failed', response.status, body));
  }
  if (typeof body.json.device_code !== 'string' || typeof body.json.user_code !== 'string') {
    throw new BgngError('DAH device authorization failed: missing device_code or user_code');
  }
  return body.json as unknown as DeviceAuthorization;
}

async function pollUntilApproved(
  client: DahClient,
  deviceAuth: DeviceAuthorization,
  intervalMs: number,
): Promise<string> {
  const deadline = Date.now() + deviceAuth.expires_in * 1000;

  while (Date.now() < deadline) {
    const response = await client.fetchFn(new URL(ENDPOINTS.deviceToken, client.origin), {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
        client_id: client.clientId,
        device_code: deviceAuth.device_code,
      }),
    });
    const body = await readBody(response);

    // RFC 8628 signals a still-pending approval as an OAuth error, and servers are
    // free to send it with a 4xx status. Interpret the error code before the status.
    if (typeof body.json.error === 'string') {
      if (body.json.error === 'authorization_pending' || body.json.error === 'slow_down') {
        if (intervalMs > 0) {
          await new Promise(resolve => setTimeout(resolve, intervalMs));
        }
        continue;
      }
      throw new BgngError(`DAH device authorization denied: ${describeOAuthError(body.json)}`);
    }

    if (!response.ok) {
      throw new BgngError(failureMessage('DAH device poll failed', response.status, body));
    }

    const sessionToken =
      typeof body.json.session_token === 'string'
        ? body.json.session_token
        : typeof body.json.access_token === 'string'
          ? body.json.access_token
          : undefined;
    if (!sessionToken) {
      throw new BgngError('DAH device poll returned no session token');
    }
    return sessionToken;
  }
  throw new BgngError('DAH device authorization timed out');
}

async function jsonAuthorize(
  client: DahClient,
  sessionBearer: string,
  codeChallenge: string,
): Promise<string> {
  const url = new URL(ENDPOINTS.authorize, client.origin);
  url.searchParams.set('client_id', client.clientId);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('redirect_uri', DAH_REDIRECT_URI);
  url.searchParams.set('scope', DAH_SCOPE);
  url.searchParams.set('resource', client.resource);
  url.searchParams.set('code_challenge', codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');

  const response = await client.fetchFn(url, {
    method: 'GET',
    headers: {
      authorization: `Bearer ${sessionBearer}`,
      accept: 'application/json',
    },
  });
  const body = await readBody(response);
  if (!response.ok) {
    throw new BgngError(failureMessage('DAH authorize failed', response.status, body));
  }

  const code = extractCodeFromBody(body.json);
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
  client: DahClient,
  code: string,
  codeVerifier: string,
): Promise<Record<string, unknown>> {
  return tokenRequest(client, new URL(ENDPOINTS.token, client.origin), {
    grant_type: 'authorization_code',
    code,
    code_verifier: codeVerifier,
    redirect_uri: DAH_REDIRECT_URI,
    client_id: client.clientId,
    resource: client.resource,
  });
}

async function tokenRequest(
  client: DahClient,
  url: URL,
  body: Record<string, string>,
): Promise<Record<string, unknown>> {
  const response = await client.fetchFn(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      accept: 'application/json',
    },
    body: new URLSearchParams(body).toString(),
  });
  const parsed = await readBody(response);
  if (!response.ok) {
    throw new BgngError(failureMessage('DAH token request failed', response.status, parsed));
  }
  return parsed.json;
}

interface ParsedBody {
  json: Record<string, unknown>;
  raw: string;
}

async function readBody(response: Response): Promise<ParsedBody> {
  let raw = '';
  try {
    raw = await response.text();
  } catch {
    return { json: {}, raw: '' };
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return { json: parsed as Record<string, unknown>, raw };
    }
  } catch {
    // Not JSON; the raw text is still worth reporting.
  }
  return { json: {}, raw };
}

/** Renders an OAuth error object as `code: description`, or just `code`. */
function describeOAuthError(body: Record<string, unknown>): string {
  const code = typeof body.error === 'string' ? body.error : '';
  const description = typeof body.error_description === 'string' ? body.error_description : '';
  if (code && description) {
    return `${code}: ${description}`;
  }
  return code || description;
}

/**
 * Builds a failure message that keeps whatever the server said. An OAuth error
 * object is preferred; otherwise a short excerpt of the raw body is attached, so
 * a non-JSON gateway error is not reduced to a bare status code.
 */
function failureMessage(prefix: string, status: number, body: ParsedBody): string {
  const described = describeOAuthError(body.json);
  if (described) {
    return `${prefix} (${status}): ${described}`;
  }
  const excerpt = body.raw.trim().slice(0, 200);
  return excerpt ? `${prefix} (${status}): ${excerpt}` : `${prefix} (${status})`;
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
