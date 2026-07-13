import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { BgngError } from '../../types.js';
import { getBgngHome } from '../../utils/paths.js';
import type { GatewaySessionRecord, IdeSessionStoreData } from './types.js';

export function getIdeSessionsPath(): string {
  return path.join(getBgngHome(), 'ide', 'sessions.json');
}

export function readIdeSessionStore(): IdeSessionStoreData {
  const file = getIdeSessionsPath();
  if (!existsSync(file)) {
    return { gatewaySessions: {} };
  }

  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8')) as Partial<IdeSessionStoreData>;
    const store = {
      gatewaySessions: normalizeGatewaySessions(parsed.gatewaySessions),
    };
    if (JSON.stringify(store) !== JSON.stringify(parsed)) {
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, `${JSON.stringify(store, null, 2)}\n`, 'utf8');
    }
    return store;
  } catch {
    throw new BgngError(`IDE session store is malformed: ${file}`);
  }
}

export async function writeGatewaySession(
  profileId: string,
  session: GatewaySessionRecord
): Promise<void> {
  const store = readIdeSessionStore();
  store.gatewaySessions[profileId] = session;
  mkdirSync(path.dirname(getIdeSessionsPath()), { recursive: true });
  writeFileSync(getIdeSessionsPath(), `${JSON.stringify(store, null, 2)}\n`, 'utf8');
}

export async function getGatewaySession(profileId: string): Promise<GatewaySessionRecord | undefined> {
  return readIdeSessionStore().gatewaySessions[profileId];
}

export async function deleteGatewaySession(profileId: string): Promise<void> {
  const store = readIdeSessionStore();
  delete store.gatewaySessions[profileId];
  mkdirSync(path.dirname(getIdeSessionsPath()), { recursive: true });
  writeFileSync(getIdeSessionsPath(), `${JSON.stringify(store, null, 2)}\n`, 'utf8');
}

function normalizeGatewaySessions(value: unknown): Record<string, GatewaySessionRecord> {
  if (!value || typeof value !== 'object') {
    return {};
  }

  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([profileId, session]) => [
      profileId,
      normalizeGatewaySession(session),
    ])
  );
}

function normalizeGatewaySession(raw: unknown): GatewaySessionRecord {
  if (raw && typeof raw === 'object') {
    const record = raw as Record<string, unknown>;
    // Legacy inputs are accepted only for one-way on-disk migration.
    if (record.strategy === 'darwinian') {
      return {
        ...record,
        strategy: 'managed-session',
      } as GatewaySessionRecord;
    }
  }
  return raw as GatewaySessionRecord;
}
