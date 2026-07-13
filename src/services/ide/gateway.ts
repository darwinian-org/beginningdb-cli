// ABOUTME: Gateway health checks, stat probes, and auth status classification.
// ABOUTME: Validates connectivity and auth for gateway-mode IDE profiles.

import { BgngError } from '../../types.js';
import type {
  GatewayIdeProfileRecord,
  IdeGatewayAuthStatus,
  IdeGatewayProbeResult
} from './types.js';
import { getGatewaySession } from './session-store.js';

export async function resolveGatewayRuntimeAuth(profileId: string) {
  const session = await getGatewaySession(profileId);
  if (!session) {
    throw new BgngError(`No gateway session configured for IDE profile: ${profileId}`);
  }

  return {
    kind: session.strategy === 'manual-token' ? 'gateway-token' as const : 'gateway-session' as const,
    token: session.token,
  };
}

export async function probeGatewayProfile(
  profile: GatewayIdeProfileRecord,
  input: { token?: string } = {},
  deps: { fetchFn?: typeof fetch } = {}
): Promise<IdeGatewayProbeResult> {
  const verifiedAt = new Date().toISOString();
  const health = await probeGatewayHealth(profile.gatewayUrl, deps.fetchFn);
  if (!health.ok) {
    return {
      kind: 'vfs-gateway',
      gatewayUrl: profile.gatewayUrl,
      workspaceId: profile.workspaceId,
      filesystemId: profile.filesystemId,
      tokenPresent: Boolean(input.token),
      verifiedAt,
      health,
      stat: { ok: false, error: 'health probe failed' },
      authStatus: 'unreachable',
    };
  }

  let response = await gatewayRequest(
    profile.gatewayUrl,
    '/v1/storage/stat',
    {
      workspaceId: profile.workspaceId,
      filesystemId: profile.filesystemId,
      path: '/',
    },
    input.token,
    deps.fetchFn
  );
  if (shouldFallbackToLegacyPathStat(response)) {
    response = await gatewayRequest(
      profile.gatewayUrl,
      '/v1/paths/stat',
      {
        workspaceId: profile.workspaceId,
        filesystemId: profile.filesystemId,
        path: '/',
      },
      input.token,
      deps.fetchFn
    );
  }
  const malformedResponse =
    response.ok ? validateGatewayStatPayload(response.text) : undefined;

  return {
    kind: 'vfs-gateway',
    gatewayUrl: profile.gatewayUrl,
    workspaceId: profile.workspaceId,
    filesystemId: profile.filesystemId,
    tokenPresent: Boolean(input.token),
    verifiedAt,
    health,
    stat: {
      ok: response.ok && !malformedResponse,
      status: response.status,
      ...(response.ok
        ? malformedResponse
          ? { error: malformedResponse }
          : {}
        : { error: response.text || `HTTP ${response.status}` }),
    },
    authStatus: classifyGatewayAuthStatus(response.status, Boolean(input.token), Boolean(malformedResponse)),
  };
}

function shouldFallbackToLegacyPathStat(response: { status: number; text: string }): boolean {
  if (response.status !== 404) {
    return false;
  }

  try {
    const body = JSON.parse(response.text) as Record<string, unknown>;
    if (body.failureClass === 'storage') {
      return false;
    }
    if (body.error === 'not-found' && typeof body.message === 'string' && body.message.includes('stat target')) {
      return false;
    }
  } catch {
    return true;
  }

  return true;
}

export function assertSuccessfulGatewayProbe(result: IdeGatewayProbeResult): void {
  if (!result.health.ok) {
    throw new BgngError(`VFS gateway is unreachable at ${result.gatewayUrl}: ${result.health.error ?? 'health probe failed'}`);
  }

  if (result.stat.ok) {
    return;
  }

  switch (result.authStatus) {
    case 'missing':
      throw new BgngError(`VFS gateway requires a delegated VFS token for profile ${result.filesystemId}.`);
    case 'unauthorized':
      throw new BgngError(`VFS gateway rejected the stored delegated VFS token.`);
    case 'forbidden':
      throw new BgngError(`VFS gateway denied access to filesystem ${result.filesystemId}.`);
    default:
      throw new BgngError(
        `VFS gateway probe failed for filesystem ${result.filesystemId}: ${result.stat.error ?? `HTTP ${result.stat.status ?? 'unknown'}`}`
      );
  }
}

async function probeGatewayHealth(gatewayUrl: string, fetchFn: typeof fetch = fetch) {
  try {
    let response = await fetchFn(new URL('/v1/health', gatewayUrl));
    if (response.status === 404) {
      response = await fetchFn(new URL('/health', gatewayUrl));
    }
    return {
      ok: response.ok,
      status: response.status,
      ...(response.ok ? {} : { error: await response.text() || `HTTP ${response.status}` }),
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

async function gatewayRequest(
  gatewayUrl: string,
  route: string,
  body: Record<string, unknown>,
  token: string | undefined,
  fetchFn: typeof fetch = fetch
) {
  const headers = new Headers({ 'content-type': 'application/json' });
  if (token) {
    headers.set('authorization', `Bearer ${token}`);
  }
  const response = await fetchFn(new URL(route, gatewayUrl), {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  return {
    ok: response.ok,
    status: response.status,
    text: await response.text(),
  };
}

function classifyGatewayAuthStatus(
  status: number,
  tokenPresent: boolean,
  malformed = false
): IdeGatewayAuthStatus {
  if (malformed) {
    return 'unknown';
  }
  if (status >= 200 && status < 300) {
    return 'ok';
  }
  if (status === 401) {
    return tokenPresent ? 'unauthorized' : 'missing';
  }
  if (status === 403) {
    return 'forbidden';
  }
  return 'unknown';
}

function validateGatewayStatPayload(body: string): string | undefined {
  try {
    const json = JSON.parse(body) as Record<string, unknown>;
    if (
      typeof json.path !== 'string' ||
      (json.kind !== 'file' && json.kind !== 'dir' && json.kind !== 'symlink') ||
      typeof json.size !== 'number'
    ) {
      return 'gateway returned malformed stat payload';
    }
    return undefined;
  } catch {
    return 'gateway returned malformed stat payload';
  }
}
