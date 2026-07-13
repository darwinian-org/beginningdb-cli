import { BgngError } from '../../types.js';
import { normalizeBaseUrl, normalizePathPrefix } from './path.js';
import { getActiveBgdbTargetName, resolveStoredBgdbTarget, type BgdbResolvedTarget } from './target-store.js';

export interface ResolveBgdbTargetInput {
  targetName?: string;
  baseUrl?: string;
  tenantId?: number;
  token?: string;
  pathPrefix?: string;
}

export async function resolveBgdbTarget(input: ResolveBgdbTargetInput): Promise<BgdbResolvedTarget> {
  if (input.targetName) {
    return withOverrides(resolveStoredBgdbTarget(input.targetName, 'target'), input);
  }

  const envTarget = process.env['BGDB_TARGET'];
  if (envTarget) {
    return withOverrides(resolveStoredBgdbTarget(envTarget, 'target'), input);
  }

  if (input.baseUrl || process.env['BGDB_BASE_URL']) {
    const baseUrl = input.baseUrl ?? process.env['BGDB_BASE_URL'];
    if (!baseUrl) {
      throw new BgngError('Missing bgdb base URL.');
    }
    return {
      source: input.baseUrl ? 'flags' : 'env',
      baseUrl: normalizeBaseUrl(baseUrl),
      tenantId: input.tenantId ?? parseOptionalInteger(process.env['BGDB_TENANT_ID'], 'BGDB_TENANT_ID'),
      token: input.token ?? process.env['BGDB_TOKEN'],
      pathPrefix: normalizePathPrefix(input.pathPrefix ?? process.env['BGDB_PATH_PREFIX']),
    };
  }

  const active = getActiveBgdbTargetName();
  if (active) {
    return withOverrides(resolveStoredBgdbTarget(active, 'active'), input);
  }

  throw new BgngError('Missing bgdb target: run `bgdb target create ...` or provide --base-url.');
}

export function requireBgdbTenantId(target: BgdbResolvedTarget): number {
  if (typeof target.tenantId !== 'number') {
    throw new BgngError('Missing tenant id: configure the target or provide --tenant-id.');
  }
  return target.tenantId;
}

function withOverrides(target: BgdbResolvedTarget, input: ResolveBgdbTargetInput): BgdbResolvedTarget {
  return {
    ...target,
    baseUrl: input.baseUrl ? normalizeBaseUrl(input.baseUrl) : target.baseUrl,
    tenantId: typeof input.tenantId === 'number' ? input.tenantId : target.tenantId,
    token: input.token ?? target.token,
    pathPrefix: normalizePathPrefix(input.pathPrefix ?? target.pathPrefix),
  };
}

function parseOptionalInteger(value: string | undefined, name: string): number | undefined {
  if (typeof value === 'undefined' || value === '') {
    return undefined;
  }
  const parsed = Number.parseInt(value, 10);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new BgngError(`Invalid integer for ${name}: ${value}`);
  }
  return parsed;
}
