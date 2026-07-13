import { BgngError } from '../../types.js';
import { getDirectToken } from '../ide/secret-store.js';
import { readIdeProfiles } from '../ide/profile-store.js';
import { resolveIdeProfile } from '../ide/resolve-profile.js';
import type { DirectIdeProfileRecord } from '../ide/types.js';
import { directIdePathPrefix } from '../ide/profile-validation.js';

export interface BeginningDbTarget {
  source: 'profile' | 'flags';
  profileId?: string;
  baseUrl: string;
  tenantId?: number;
  token?: string;
  pathPrefix: string;
}

export interface ResolveBeginningDbTargetInput {
  profileId?: string;
  baseUrl?: string;
  tenantId?: number;
  token?: string;
  pathPrefix?: string;
  filesystemId?: string;
}

export async function resolveBeginningDbTarget(
  input: ResolveBeginningDbTargetInput
): Promise<BeginningDbTarget> {
  if (input.profileId) {
    if (input.baseUrl || typeof input.tenantId === 'number' || input.token || input.pathPrefix || input.filesystemId) {
      throw new BgngError('Use either --profile or explicit BeginningDB connection flags, not both.');
    }
    const profile = readIdeProfiles().find(candidate => candidate.id === input.profileId);
    if (!profile) {
      throw new BgngError(`IDE profile not found: ${input.profileId}`);
    }
    if (profile.mode !== 'beginningdb.direct') {
      throw new BgngError(
        `bgng db currently supports direct BeginningDB profiles only: ${input.profileId}`
      );
    }
    const resolved = await resolveIdeProfile(profile, {
      getDirectToken,
      async getGatewaySession() {
        return undefined;
      },
    });
    const direct = resolved as DirectIdeProfileRecord & { auth: { token: string } };
    return {
      source: 'profile',
      profileId: input.profileId,
      baseUrl: direct.baseUrl,
      tenantId: direct.tenantId,
      token: direct.auth.token,
      pathPrefix: direct.pathPrefix,
    };
  }

  if (!input.baseUrl) {
    throw new BgngError('Missing BeginningDB target: provide --profile or --base-url.');
  }

  return {
    source: 'flags',
    baseUrl: normalizeBaseUrl(input.baseUrl),
    tenantId: input.tenantId,
    token: input.token,
    pathPrefix: normalizePathPrefix(input.pathPrefix ?? (input.filesystemId ? directIdePathPrefix(input.filesystemId) : '/')),
  };
}

export function resolveDbPath(
  target: BeginningDbTarget,
  userPath: string,
  input: { rawPaths?: boolean } = {}
): string {
  const normalized = normalizePath(userPath);
  if (input.rawPaths || target.pathPrefix === '/') {
    return normalized;
  }
  if (normalized.startsWith(`${target.pathPrefix}/`) || normalized === target.pathPrefix) {
    return normalized;
  }
  if (normalized === '/') {
    return target.pathPrefix;
  }
  return joinPathPrefix(target.pathPrefix, normalized);
}

export function resolveSearchPathPrefix(
  target: BeginningDbTarget,
  explicitPrefix?: string,
  input: { rawPaths?: boolean } = {}
): string | undefined {
  if (typeof explicitPrefix === 'string' && explicitPrefix.length > 0) {
    return input.rawPaths ? normalizePathPrefix(explicitPrefix) : normalizePathPrefix(resolveDbPath(target, explicitPrefix));
  }
  if (input.rawPaths || target.pathPrefix === '/') {
    return undefined;
  }
  return ensureTrailingSlash(target.pathPrefix);
}

export function requireTenantId(target: BeginningDbTarget): number {
  if (typeof target.tenantId !== 'number') {
    throw new BgngError('Missing tenant id: provide --tenant-id or use a direct BeginningDB profile.');
  }
  return target.tenantId;
}

function normalizeBaseUrl(value: string): string {
  const url = new URL(value);
  if (url.username || url.password || url.search || url.hash) {
    throw new BgngError('baseUrl must not contain credentials, query tokens, or fragments');
  }
  return url.toString().replace(/\/$/, '');
}

function normalizePathPrefix(value: string): string {
  const normalized = normalizePath(value);
  return normalized === '/' ? '/' : normalized.replace(/\/+$/, '');
}

function normalizePath(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    return '/';
  }
  const withLeading = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return withLeading.replace(/\/{2,}/g, '/');
}

function joinPathPrefix(prefix: string, path: string): string {
  if (prefix === '/') {
    return path;
  }
  return `${prefix}${path === '/' ? '' : path}`;
}

function ensureTrailingSlash(value: string): string {
  return value.endsWith('/') ? value : `${value}/`;
}
