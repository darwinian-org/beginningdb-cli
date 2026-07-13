// ABOUTME: Discovers org workspace IDE profiles from a BeginningDB gateway /profiles endpoint.
// ABOUTME: Normalizes org-management payloads into canonical id == workspaceId == filesystemId records.

import { BgngError } from '../../types.js';
import { validateIdeProfile } from './profile-validation.js';
import type { GatewayIdeProfileRecord } from './types.js';

export async function discoverOrgWorkspaceProfiles(input: {
  gatewayConnection: GatewayIdeProfileRecord;
  accessToken: string;
  fetchFn?: typeof fetch;
}): Promise<GatewayIdeProfileRecord[]> {
  const fetchFn = input.fetchFn ?? fetch;
  const response = await fetchFn(new URL('/profiles', input.gatewayConnection.gatewayUrl), {
    headers: { authorization: `Bearer ${input.accessToken}` },
  });
  if (!response.ok) {
    throw new BgngError(`Failed to discover org workspace profiles: HTTP ${response.status}`);
  }

  const payload = await readJsonRecord(response);
  const profiles = Array.isArray(payload.profiles) ? payload.profiles : undefined;
  if (!profiles) {
    throw new BgngError('Failed to discover org workspace profiles: response missing profiles array');
  }

  return profiles
    .map(profile => normalizeDiscoveredProfile(profile, input.gatewayConnection))
    .sort((left, right) => left.label.localeCompare(right.label) || left.id.localeCompare(right.id));
}

function normalizeDiscoveredProfile(
  raw: unknown,
  gatewayConnection: GatewayIdeProfileRecord
): GatewayIdeProfileRecord {
  const record = asRecord(raw, 'profile');
  const id = optionalString(record.id);
  const workspaceId = optionalString(record.workspaceId) ?? id;
  const filesystemId = optionalString(record.filesystemId) ?? workspaceId;
  if (!workspaceId) {
    throw new BgngError('Discovered IDE profile is missing workspaceId');
  }
  if (id && id !== workspaceId) {
    throw new BgngError('Discovered IDE profile id must match workspaceId');
  }

  const mode = optionalString(record.mode);
  if (mode && mode !== 'beginningdb.gateway') {
    throw new BgngError(`Unsupported discovered IDE profile mode: ${mode}`);
  }

  const profile = validateIdeProfile({
    id: workspaceId,
    label: requiredString(record.label, 'label'),
    mode: 'beginningdb.gateway',
    gatewayUrl: optionalString(record.gatewayUrl) ?? gatewayConnection.gatewayUrl,
    workspaceId,
    filesystemId,
  }) as GatewayIdeProfileRecord;

  const orgId = optionalString(record.orgId);
  const rebacResource = normalizeRebacResource(record.rebacResource);
  return {
    ...profile,
    ...(orgId ? { orgId } : {}),
    gatewayConnectionId: gatewayConnection.id,
    ...(rebacResource ? { rebacResource } : {}),
  };
}

async function readJsonRecord(response: Response): Promise<Record<string, unknown>> {
  try {
    return asRecord(await response.json(), 'response');
  } catch (error) {
    if (error instanceof BgngError) {
      throw error;
    }
    throw new BgngError('Failed to discover org workspace profiles: response is not valid JSON');
  }
}

function normalizeRebacResource(value: unknown): GatewayIdeProfileRecord['rebacResource'] | undefined {
  if (!value || typeof value !== 'object') {
    return undefined;
  }
  const record = value as Record<string, unknown>;
  if (record.type !== 'library') {
    return undefined;
  }
  const id = optionalString(record.id);
  return id ? { type: 'library', id } : undefined;
}

function asRecord(value: unknown, name: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new BgngError(`Invalid ${name} payload`);
  }
  return value as Record<string, unknown>;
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
