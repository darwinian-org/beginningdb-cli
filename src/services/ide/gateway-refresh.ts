// ABOUTME: Refreshes gateway session tokens for IDE profiles.
// ABOUTME: Supports manual-token (no-op) and managed-session (DAH token refresh) strategies.

import { BgngError } from '../../types.js';
import type {
  GatewayManagedRefreshSecretRecord,
  GatewayManagedSessionRecord,
  GatewayRefreshSecretRecord,
  GatewaySessionRecord
} from './types.js';

export async function refreshGatewaySessionAuth(input: {
  session: GatewaySessionRecord;
  getRefreshSecret: () => Promise<GatewayRefreshSecretRecord | undefined>;
  dahRefresh: (input: {
    origin: string;
    resource?: string;
    clientId?: string;
    refreshToken: string;
  }) => Promise<{
    accessToken: string;
    refreshToken: string;
    expiresAt: string;
    subject: string;
    email?: string;
  }>;
  now?: () => Date;
}): Promise<{
  session: GatewaySessionRecord;
  secret: GatewayRefreshSecretRecord | undefined;
}> {
  const now = input.now ?? (() => new Date());
  if (input.session.strategy === 'manual-token') {
    return {
      session: input.session,
      secret: undefined,
    };
  }

  const secret = await input.getRefreshSecret();
  if (!secret || secret.strategy !== 'managed-session') {
    throw new BgngError('Missing DAH refresh secret for gateway session');
  }

  const refreshed = await input.dahRefresh({
    origin: input.session.dahOrigin,
    resource: input.session.dahResource,
    clientId: input.session.dahClientId,
    refreshToken: secret.refreshToken,
  });

  const nextSession: GatewayManagedSessionRecord = {
    ...input.session,
    token: refreshed.accessToken,
    tokenExpiresAt: refreshed.expiresAt,
    refreshedAt: now().toISOString(),
    subject: refreshed.subject,
    email: refreshed.email,
  };
  const nextSecret: GatewayManagedRefreshSecretRecord = {
    strategy: 'managed-session',
    refreshToken: refreshed.refreshToken,
  };
  return {
    session: nextSession,
    secret: nextSecret,
  };
}

export function isNearExpiry(expiresAt: string | undefined, now: Date): boolean {
  if (!expiresAt) {
    return false;
  }
  const expirationMs = Date.parse(expiresAt);
  if (Number.isNaN(expirationMs)) {
    return false;
  }
  return expirationMs <= now.getTime() + 60_000;
}
