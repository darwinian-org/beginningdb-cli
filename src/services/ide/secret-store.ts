import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { BgngError } from '../../types.js';
import { getBgngHome } from '../../utils/paths.js';
import type { GatewayRefreshSecretRecord, IdeSecretStoreData } from './types.js';

export function getIdeSecretsPath(): string {
  return path.join(getBgngHome(), 'ide', 'secrets.json');
}

export function readIdeSecretStore(): IdeSecretStoreData {
  const file = getIdeSecretsPath();
  if (!existsSync(file)) {
    return { directTokens: {}, gatewayRefreshSecrets: {} };
  }

  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8')) as Partial<IdeSecretStoreData>;
    const store = {
      directTokens: parsed.directTokens ?? {},
      gatewayRefreshSecrets: normalizeGatewayRefreshSecrets(parsed.gatewayRefreshSecrets),
    };
    if (JSON.stringify(store) !== JSON.stringify(parsed)) {
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, `${JSON.stringify(store, null, 2)}\n`, 'utf8');
    }
    return store;
  } catch {
    throw new BgngError(`IDE secret store is malformed: ${file}`);
  }
}

export async function writeDirectToken(profileId: string, token: string): Promise<void> {
  const store = readIdeSecretStore();
  store.directTokens[profileId] = token;
  mkdirSync(path.dirname(getIdeSecretsPath()), { recursive: true });
  writeFileSync(getIdeSecretsPath(), `${JSON.stringify(store, null, 2)}\n`, 'utf8');
}

export async function getDirectToken(profileId: string): Promise<string | undefined> {
  return readIdeSecretStore().directTokens[profileId];
}

export async function deleteDirectToken(profileId: string): Promise<void> {
  const store = readIdeSecretStore();
  delete store.directTokens[profileId];
  mkdirSync(path.dirname(getIdeSecretsPath()), { recursive: true });
  writeFileSync(getIdeSecretsPath(), `${JSON.stringify(store, null, 2)}\n`, 'utf8');
}

export async function writeGatewayRefreshSecret(
  profileId: string,
  secret: GatewayRefreshSecretRecord
): Promise<void> {
  const store = readIdeSecretStore();
  store.gatewayRefreshSecrets[profileId] = secret;
  mkdirSync(path.dirname(getIdeSecretsPath()), { recursive: true });
  writeFileSync(getIdeSecretsPath(), `${JSON.stringify(store, null, 2)}\n`, 'utf8');
}

export async function getGatewayRefreshSecret(
  profileId: string
): Promise<GatewayRefreshSecretRecord | undefined> {
  return readIdeSecretStore().gatewayRefreshSecrets[profileId];
}

export async function deleteGatewayRefreshSecret(profileId: string): Promise<void> {
  const store = readIdeSecretStore();
  delete store.gatewayRefreshSecrets[profileId];
  mkdirSync(path.dirname(getIdeSecretsPath()), { recursive: true });
  writeFileSync(getIdeSecretsPath(), `${JSON.stringify(store, null, 2)}\n`, 'utf8');
}

function normalizeGatewayRefreshSecrets(value: unknown): Record<string, GatewayRefreshSecretRecord> {
  if (!value || typeof value !== 'object') {
    return {};
  }

  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([profileId, secret]) => [
      profileId,
      normalizeGatewayRefreshSecret(secret),
    ])
  );
}

function normalizeGatewayRefreshSecret(raw: unknown): GatewayRefreshSecretRecord {
  if (raw && typeof raw === 'object') {
    const record = raw as Record<string, unknown>;
    // Legacy inputs are accepted only for one-way on-disk migration.
    if (record.strategy === 'darwinian') {
      return {
        ...record,
        strategy: 'managed-session',
      } as GatewayRefreshSecretRecord;
    }
  }
  return raw as GatewayRefreshSecretRecord;
}
