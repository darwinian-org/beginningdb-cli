// ABOUTME: Validates and normalizes IDE profile input into canonical profile records.
// ABOUTME: Enforces URL safety, required fields, and mode-specific constraints.

import { BgngError } from '../../types.js';
import type { IdeProfileRecord } from './types.js';

type DirectIdeProfileInput = {
  id: string;
  label: string;
  mode: 'beginningdb.direct';
  baseUrl: string;
  tenantId: number;
  workspaceId?: string;
  filesystemId?: string;
  pathPrefix?: string;
};

type GatewayIdeProfileInput = {
  id: string;
  label: string;
  mode: 'beginningdb.gateway';
  gatewayUrl: string;
  workspaceId?: string;
  filesystemId?: string;
};

type IdeProfileInput = DirectIdeProfileInput | GatewayIdeProfileInput;

export function directIdePathPrefix(filesystemId: string): string {
  return `/.bgdb-vfs/filesystems/${filesystemId}`;
}

export function validateIdeProfile(input: IdeProfileInput): IdeProfileRecord {
  const selector = resolveWorkspaceSelector(input);

  if (input.mode === 'beginningdb.direct') {
    return {
      id: requiredString(input.id, 'id'),
      label: requiredString(input.label, 'label'),
      mode: 'beginningdb.direct',
      baseUrl: normalizeSafeUrl(input.baseUrl, 'baseUrl'),
      tenantId: requiredPositiveInteger(input.tenantId, 'tenantId'),
      workspaceId: selector.workspaceId,
      filesystemId: selector.filesystemId,
      pathPrefix: directIdePathPrefix(selector.filesystemId),
    };
  }

  if (input.mode === 'beginningdb.gateway') {
    return {
      id: requiredString(input.id, 'id'),
      label: requiredString(input.label, 'label'),
      mode: 'beginningdb.gateway',
      gatewayUrl: normalizeSafeUrl(input.gatewayUrl, 'gatewayUrl'),
      workspaceId: selector.workspaceId,
      filesystemId: selector.filesystemId,
      pathPrefix: '/',
    };
  }

  throw new BgngError(`Unsupported IDE profile mode: ${(input as { mode?: string }).mode ?? 'unknown'}`);
}

function resolveWorkspaceSelector(input: { workspaceId?: unknown; filesystemId?: unknown }): {
  workspaceId: string;
  filesystemId: string;
} {
  const workspaceId = optionalString(input.workspaceId);
  const filesystemId = optionalString(input.filesystemId);
  const canonical = workspaceId ?? filesystemId;
  if (!canonical) {
    throw new BgngError('Missing required string field: workspaceId or filesystemId');
  }
  if (workspaceId && filesystemId && workspaceId !== filesystemId) {
    throw new BgngError('workspaceId and filesystemId must match');
  }
  return { workspaceId: canonical, filesystemId: canonical };
}

function normalizeSafeUrl(value: unknown, field: string): string {
  const url = new URL(requiredString(value, field));
  if (url.username || url.password || url.search || url.hash) {
    throw new BgngError(`${field} must not contain credentials, query tokens, or fragments`);
  }
  return url.toString().replace(/\/$/, '');
}

function requiredString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new BgngError(`Missing required string field: ${field}`);
  }
  return value;
}

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function requiredPositiveInteger(value: unknown, field: string): number {
  if (!Number.isInteger(value) || (value as number) <= 0) {
    throw new BgngError(`Missing required positive integer field: ${field}`);
  }
  return value as number;
}
