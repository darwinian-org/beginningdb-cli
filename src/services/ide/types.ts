// ABOUTME: Core type definitions for IDE profiles, sessions, secrets, and auth resolution.
// ABOUTME: Supports direct BeginningDB and DAH-authenticated gateway backend modes.

export type IdeBackendMode = 'beginningdb.direct' | 'beginningdb.gateway';

export type IdeInstallTarget = 'stock-vscode' | 'packaged-fork';

export interface IdeProfileRecordBase {
  id: string;
  label: string;
  mode: IdeBackendMode;
  workspaceId: string;
  filesystemId: string;
}

export interface DirectIdeProfileRecord extends IdeProfileRecordBase {
  mode: 'beginningdb.direct';
  baseUrl: string;
  tenantId: number;
  pathPrefix: string;
}

export interface GatewayIdeProfileRecord extends IdeProfileRecordBase {
  mode: 'beginningdb.gateway';
  gatewayUrl: string;
  pathPrefix: '/';
  orgId?: string;
  gatewayConnectionId?: string;
  rebacResource?: {
    type: 'library';
    id: string;
  };
}

export type IdeProfileRecord = DirectIdeProfileRecord | GatewayIdeProfileRecord;

export interface IdeRuntimeMetadata {
  selectedTarget?: IdeInstallTarget;
  selectedProfileId?: string;
  cliContractVersion: 1;
}

export interface IdeResolvedAuth {
  kind: 'bearer';
  token: string;
}

export interface IdeResolvedGatewayTokenAuth {
  kind: 'gateway-token';
  token: string;
  expiresAt?: string;
  canRefresh: false;
  sessionKind: 'manual-token';
}

export interface IdeResolvedGatewayManagedAuth {
  kind: 'gateway-session';
  token: string;
  expiresAt?: string;
  canRefresh: true;
  sessionKind: 'managed-session';
  subject: string;
  email?: string;
}

export interface IdeResolvedDelegatedVfsAuth {
  kind: 'delegated-vfs';
  token: string;
  expiresAt?: string;
  canRefresh: boolean;
  strategy: GatewaySessionStrategy;
  jti?: string;
}

export type IdeResolvedGatewayAuth =
  | IdeResolvedGatewayTokenAuth
  | IdeResolvedGatewayManagedAuth
  | IdeResolvedDelegatedVfsAuth;

export interface IdeDirectProbeEndpointResult {
  ok: boolean;
  status?: number;
  error?: string;
}

export type IdeDirectAuthStatus = 'not-required' | 'ok' | 'missing' | 'unauthorized' | 'forbidden' | 'unknown';

export interface IdeDirectProbeResult {
  kind: 'direct-beginningdb';
  baseUrl: string;
  pathPrefix: string;
  tokenPresent: boolean;
  verifiedAt: string;
  health: IdeDirectProbeEndpointResult;
  namespace: IdeDirectProbeEndpointResult;
  authStatus: IdeDirectAuthStatus;
}

export type IdeGatewayAuthStatus = 'ok' | 'missing' | 'unauthorized' | 'forbidden' | 'unreachable' | 'unknown';

export interface IdeGatewayProbeResult {
  kind: 'vfs-gateway';
  gatewayUrl: string;
  workspaceId: string;
  filesystemId: string;
  tokenPresent: boolean;
  verifiedAt: string;
  health: IdeDirectProbeEndpointResult;
  stat: IdeDirectProbeEndpointResult;
  authStatus: IdeGatewayAuthStatus;
}

export type GatewaySessionStrategy = 'manual-token' | 'managed-session';

export interface GatewayManualTokenSessionRecord {
  strategy: 'manual-token';
  token: string;
  tokenExpiresAt?: string;
  refreshedAt: string;
}

export interface GatewayManagedSessionRecord {
  strategy: 'managed-session';
  token: string;
  tokenExpiresAt: string;
  refreshedAt: string;
  dahOrigin: string;
  /** Audience this session's tokens were minted for. Absent means the shipped default. */
  dahResource?: string;
  /** OAuth client the session was opened as. Absent means the shipped default. */
  dahClientId?: string;
  subject: string;
  email?: string;
}

export type GatewaySessionRecord =
  | GatewayManualTokenSessionRecord
  | GatewayManagedSessionRecord;

export interface GatewayManagedRefreshSecretRecord {
  strategy: 'managed-session';
  refreshToken: string;
}

export type GatewayRefreshSecretRecord = GatewayManagedRefreshSecretRecord;

export interface IdeSecretStoreData {
  directTokens: Record<string, string>;
  gatewayRefreshSecrets: Record<string, GatewayRefreshSecretRecord>;
}

export interface IdeSessionStoreData {
  gatewaySessions: Record<string, GatewaySessionRecord>;
}

export type IdeResolvedProfile =
  | (DirectIdeProfileRecord & { auth: IdeResolvedAuth })
  | (GatewayIdeProfileRecord & { auth: IdeResolvedGatewayAuth });

export type IdeResolvedProfileWithVerification = IdeResolvedProfile & {
  verification?: IdeDirectProbeResult | IdeGatewayProbeResult;
};
