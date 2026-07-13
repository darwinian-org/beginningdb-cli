import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { BgngError } from '../../types.js';
import { getBgngHome } from '../../utils/paths.js';
import type { IdeProfileRecord } from './types.js';

export function getIdeDir(): string {
  return path.join(getBgngHome(), 'ide');
}

export function getIdeProfilesPath(): string {
  return path.join(getIdeDir(), 'profiles.json');
}

export function readIdeProfiles(): IdeProfileRecord[] {
  const file = getIdeProfilesPath();
  if (!existsSync(file)) {
    return [];
  }

  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8')) as unknown[];
    const migrated = parsed.map(normalizeIdeProfile);
    if (JSON.stringify(migrated) !== JSON.stringify(parsed)) {
      writeIdeProfiles(migrated);
    }
    return migrated;
  } catch {
    throw new BgngError(`IDE profile store is malformed: ${file}`);
  }
}

export function writeIdeProfiles(profiles: IdeProfileRecord[]): void {
  mkdirSync(getIdeDir(), { recursive: true });
  writeFileSync(getIdeProfilesPath(), `${JSON.stringify(profiles, null, 2)}\n`, 'utf8');
}

function normalizeIdeProfile(raw: unknown): IdeProfileRecord {
  if (raw && typeof raw === 'object') {
    const record = raw as Record<string, unknown>;
    const workspaceId = optionalString(record.workspaceId);
    const filesystemId = optionalString(record.filesystemId);
    const canonicalSelector = workspaceId ?? filesystemId;
    if (workspaceId && filesystemId && workspaceId !== filesystemId) {
      throw new BgngError('IDE profile store has mismatched workspaceId and filesystemId');
    }
    const selectorFields = canonicalSelector
      ? {
          workspaceId: canonicalSelector,
          filesystemId: canonicalSelector,
        }
      : {};
    // Legacy inputs are accepted only for one-way on-disk migration.
    if (record.mode === 'iminds.gateway' || record.mode === 'darwinian.gateway') {
      return {
        ...record,
        ...selectorFields,
        mode: 'beginningdb.gateway',
      } as IdeProfileRecord;
    }
    return {
      ...record,
      ...selectorFields,
    } as IdeProfileRecord;
  }
  return raw as IdeProfileRecord;
}

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}
