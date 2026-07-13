// ABOUTME: Resolves stored auth for an IDE profile into a runtime-usable credential.
// ABOUTME: Handles direct bearer tokens and gateway sessions (manual-token, managed-session).

import { BgngError } from '../../types.js';
import type {
  GatewaySessionRecord,
  IdeProfileRecord,
  IdeResolvedProfile
} from './types.js';

const DEFAULT_DELEGATED_VFS_SCOPES = [
  'content.read',
  'content.write',
  'metadata.read',
  'paths.write',
];

export interface MintGatewayChildTokenInput {
  gatewayUrl: string;
  accessToken: string;
  workspaceId: string;
  scopes?: string[];
}

export interface MintGatewayChildTokenResult {
  token: string;
  expiresAt?: string;
  jti?: string;
}

interface ResolveIdeProfileDeps {
  getDirectToken(profileId: string): Promise<string | undefined>;
  getGatewaySession(profileId: string): Promise<GatewaySessionRecord | undefined>;
  mintGatewayChildToken?(input: MintGatewayChildTokenInput): Promise<MintGatewayChildTokenResult>;
}

export async function resolveIdeProfile(
  profile: IdeProfileRecord,
  deps: ResolveIdeProfileDeps
): Promise<IdeResolvedProfile> {
  if (profile.mode === 'beginningdb.direct') {
    const token = (await deps.getDirectToken(profile.id)) ?? '';
    return {
      ...profile,
      auth: {
        kind: 'bearer',
        token,
      },
    };
  }

  const sessionProfileId = profile.gatewayConnectionId ?? profile.id;
  const session = await deps.getGatewaySession(sessionProfileId);
  if (!session) {
    throw new BgngError(`Missing gateway session for IDE profile: ${sessionProfileId}`);
  }

  if (profile.gatewayConnectionId) {
    const mint = deps.mintGatewayChildToken ?? mintGatewayChildToken;
    const childToken = await mint({
      gatewayUrl: profile.gatewayUrl,
      accessToken: session.token,
      workspaceId: profile.workspaceId,
    });
    return {
      ...profile,
      auth: {
        kind: 'delegated-vfs',
        token: childToken.token,
        ...(childToken.expiresAt ? { expiresAt: childToken.expiresAt } : {}),
        canRefresh: session.strategy === 'managed-session',
        strategy: session.strategy,
        ...(childToken.jti ? { jti: childToken.jti } : {}),
      },
    };
  }

  if (session.strategy === 'manual-token') {
    return {
      ...profile,
      auth: {
        kind: 'gateway-token',
        token: session.token,
        ...(session.tokenExpiresAt ? { expiresAt: session.tokenExpiresAt } : {}),
        canRefresh: false,
        sessionKind: 'manual-token',
      },
    };
  }

  return {
    ...profile,
    auth: {
      kind: 'gateway-session',
      token: session.token,
      ...(session.tokenExpiresAt ? { expiresAt: session.tokenExpiresAt } : {}),
      canRefresh: true,
      sessionKind: 'managed-session',
      subject: session.subject,
      email: session.email,
    },
  };
}

export async function mintGatewayChildToken(
  input: MintGatewayChildTokenInput,
  fetchFn: typeof fetch = fetch
): Promise<MintGatewayChildTokenResult> {
  const response = await fetchFn(new URL('/auth/token', input.gatewayUrl), {
    method: 'POST',
    headers: {
      authorization: `Bearer ${input.accessToken}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      workspaceId: input.workspaceId,
      scopes: input.scopes ?? DEFAULT_DELEGATED_VFS_SCOPES,
    }),
  });
  if (!response.ok) {
    throw new BgngError(`Failed to mint delegated VFS token for workspace ${input.workspaceId}: HTTP ${response.status}`);
  }

  const body = await readJsonRecord(response);
  const token = requiredString(body.token, 'token');
  return {
    token,
    ...normalizeExpiresAt(body.expiresAt ?? body.expires_at),
    ...normalizeJti(body.jti),
  };
}

function readJsonRecord(response: Response): Promise<Record<string, unknown>> {
  return response.json().then(value => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new BgngError('Failed to mint delegated VFS token: response is not a JSON object');
    }
    return value as Record<string, unknown>;
  });
}

function normalizeExpiresAt(value: unknown): { expiresAt?: string } {
  if (typeof value === 'string' && value.length > 0) {
    return { expiresAt: value };
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return { expiresAt: new Date(value * 1000).toISOString() };
  }
  return {};
}

function normalizeJti(value: unknown): { jti?: string } {
  return typeof value === 'string' && value.length > 0 ? { jti: value } : {};
}

function requiredString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new BgngError(`Missing required string field: ${field}`);
  }
  return value;
}
