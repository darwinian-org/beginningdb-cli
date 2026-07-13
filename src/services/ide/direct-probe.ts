import { BgngError } from '../../types.js';
import { beginningDbRequest, type BeginningDbFetchDeps } from './beginningdb-client.js';
import type { DirectIdeProfileRecord, IdeDirectAuthStatus, IdeDirectProbeResult } from './types.js';

export async function probeDirectProfile(
  profile: DirectIdeProfileRecord,
  input: { token?: string } = {},
  deps: BeginningDbFetchDeps = {}
): Promise<IdeDirectProbeResult> {
  const verifiedAt = new Date().toISOString();

  const health = await probeHealth(profile.baseUrl, deps);
  if (!health.ok) {
    return {
      kind: 'direct-beginningdb',
      baseUrl: profile.baseUrl,
      pathPrefix: profile.pathPrefix,
      tokenPresent: Boolean(input.token),
      verifiedAt,
      health,
      namespace: {
        ok: false,
        error: 'health probe failed',
      },
      authStatus: 'unknown',
    };
  }

  const namespaceResponse = await beginningDbRequest(
    {
      baseUrl: profile.baseUrl,
      tenantId: profile.tenantId,
      token: input.token,
      method: 'GET',
      path: `/v1/stat${profile.pathPrefix}`,
    },
    deps
  );

  const authStatus = classifyAuthStatus(namespaceResponse.status, Boolean(input.token));

  return {
    kind: 'direct-beginningdb',
    baseUrl: profile.baseUrl,
    pathPrefix: profile.pathPrefix,
    tokenPresent: Boolean(input.token),
    verifiedAt,
    health,
    namespace: {
      ok: namespaceResponse.ok,
      status: namespaceResponse.status,
      ...(namespaceResponse.ok ? {} : { error: namespaceResponse.text || `HTTP ${namespaceResponse.status}` }),
    },
    authStatus,
  };
}

export function assertSuccessfulDirectProbe(result: IdeDirectProbeResult): void {
  if (!result.health.ok) {
    throw new BgngError(`BeginningDB is unreachable at ${result.baseUrl}: ${result.health.error ?? 'health probe failed'}`);
  }

  if (result.namespace.ok) {
    return;
  }

  if (result.authStatus === 'missing') {
    throw new BgngError(`BeginningDB requires auth for ${result.baseUrl}; run "bgng ide login --profile <id> --token <token>" first.`);
  }
  if (result.authStatus === 'unauthorized') {
    throw new BgngError(`BeginningDB rejected the stored auth token for ${result.baseUrl}.`);
  }
  if (result.authStatus === 'forbidden') {
    throw new BgngError(`BeginningDB denied access to tenant/path ${result.pathPrefix}.`);
  }
  if (result.namespace.status === 404) {
    throw new BgngError(`BeginningDB namespace not found: ${result.pathPrefix}`);
  }

  throw new BgngError(
    `BeginningDB probe failed for ${result.pathPrefix}: ${result.namespace.error ?? `HTTP ${result.namespace.status ?? 'unknown'}`}`
  );
}

async function probeHealth(baseUrl: string, deps: BeginningDbFetchDeps): Promise<IdeDirectProbeResult['health']> {
  try {
    const response = await beginningDbRequest(
      {
        baseUrl,
        method: 'GET',
        path: '/healthz',
      },
      deps
    );
    return {
      ok: response.ok,
      status: response.status,
      ...(response.ok ? {} : { error: response.text || `HTTP ${response.status}` }),
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

function classifyAuthStatus(status: number, tokenPresent: boolean): IdeDirectAuthStatus {
  if (status >= 200 && status < 300) {
    return tokenPresent ? 'ok' : 'not-required';
  }
  if (status === 401) {
    return tokenPresent ? 'unauthorized' : 'missing';
  }
  if (status === 403) {
    return 'forbidden';
  }
  return 'unknown';
}

