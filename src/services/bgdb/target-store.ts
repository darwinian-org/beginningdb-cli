import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { BgngError } from '../../types.js';
import { getBgdbHome } from '../../utils/paths.js';
import { normalizeBaseUrl, normalizePathPrefix } from './path.js';

const TARGET_STORE_VERSION = 1;
const SECRET_STORE_VERSION = 1;

interface TargetStoreFile {
  version: 1;
  active?: string;
  targets: Record<string, StoredBgdbTarget>;
}

interface SecretStoreFile {
  version: 1;
  targetTokens: Record<string, string>;
}

interface StoredBgdbTarget {
  name: string;
  baseUrl: string;
  tenantId?: number;
  pathPrefix: string;
  createdAt: string;
  updatedAt: string;
  hasToken: boolean;
}

export interface CreateBgdbTargetInput {
  name: string;
  baseUrl: string;
  tenantId?: number;
  token?: string;
  pathPrefix?: string;
}

export interface BgdbTargetView {
  name: string;
  baseUrl: string;
  tenantId?: number;
  pathPrefix: string;
  hasToken: boolean;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BgdbResolvedTarget {
  source: 'target' | 'active' | 'env' | 'flags';
  name?: string;
  baseUrl: string;
  tenantId?: number;
  token?: string;
  pathPrefix: string;
}

export function createBgdbTarget(input: CreateBgdbTargetInput): BgdbTargetView {
  const name = normalizeTargetName(input.name);
  const store = readTargetStore();
  const now = new Date().toISOString();
  const existing = store.targets[name];
  store.targets[name] = {
    name,
    baseUrl: normalizeBaseUrl(input.baseUrl),
    tenantId: input.tenantId,
    pathPrefix: normalizePathPrefix(input.pathPrefix),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    hasToken: typeof input.token === 'string' && input.token.length > 0 ? true : existing?.hasToken ?? false,
  };
  writeTargetStore(store);

  if (typeof input.token === 'string' && input.token.length > 0) {
    const secrets = readSecretStore();
    secrets.targetTokens[name] = input.token;
    writeSecretStore(secrets);
  }

  return toTargetView(store.targets[name], store.active);
}

export function listBgdbTargets(): BgdbTargetView[] {
  const store = readTargetStore();
  return Object.values(store.targets)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(target => toTargetView(target, store.active));
}

export function readBgdbTarget(name: string): BgdbTargetView | undefined {
  const store = readTargetStore();
  const normalized = normalizeTargetName(name);
  const target = store.targets[normalized];
  return target ? toTargetView(target, store.active) : undefined;
}

export function resolveStoredBgdbTarget(name: string, source: 'target' | 'active' = 'target'): BgdbResolvedTarget {
  const store = readTargetStore();
  const normalized = normalizeTargetName(name);
  const target = store.targets[normalized];
  if (!target) {
    throw new BgngError(`bgdb target not found: ${normalized}`);
  }
  const secrets = readSecretStore();
  return {
    source,
    name: normalized,
    baseUrl: target.baseUrl,
    tenantId: target.tenantId,
    token: secrets.targetTokens[normalized],
    pathPrefix: target.pathPrefix,
  };
}

export function setActiveBgdbTargetName(name: string): void {
  const store = readTargetStore();
  const normalized = normalizeTargetName(name);
  if (!store.targets[normalized]) {
    throw new BgngError(`bgdb target not found: ${normalized}`);
  }
  store.active = normalized;
  writeTargetStore(store);
}

export function getActiveBgdbTargetName(): string | undefined {
  return readTargetStore().active;
}

export function removeBgdbTarget(name: string): void {
  const store = readTargetStore();
  const normalized = normalizeTargetName(name);
  delete store.targets[normalized];
  if (store.active === normalized) {
    delete store.active;
  }
  writeTargetStore(store);

  const secrets = readSecretStore();
  delete secrets.targetTokens[normalized];
  writeSecretStore(secrets);
}

export function clearBgdbTargetStoresForTests(): void {
  rmSync(targetsPath(), { force: true });
  rmSync(secretsPath(), { force: true });
}

function readTargetStore(): TargetStoreFile {
  const filePath = targetsPath();
  if (!existsSync(filePath)) {
    return { version: TARGET_STORE_VERSION, targets: {} };
  }
  const parsed = JSON.parse(readFileSync(filePath, 'utf8')) as TargetStoreFile;
  if (parsed.version !== TARGET_STORE_VERSION || typeof parsed.targets !== 'object' || parsed.targets === null) {
    throw new BgngError('Invalid bgdb target store schema.');
  }
  return parsed;
}

function writeTargetStore(store: TargetStoreFile): void {
  mkdirSync(path.dirname(targetsPath()), { recursive: true });
  writeFileSync(targetsPath(), `${JSON.stringify(store, null, 2)}\n`, { mode: 0o600 });
}

function readSecretStore(): SecretStoreFile {
  const filePath = secretsPath();
  if (!existsSync(filePath)) {
    return { version: SECRET_STORE_VERSION, targetTokens: {} };
  }
  const parsed = JSON.parse(readFileSync(filePath, 'utf8')) as SecretStoreFile;
  if (parsed.version !== SECRET_STORE_VERSION || typeof parsed.targetTokens !== 'object' || parsed.targetTokens === null) {
    throw new BgngError('Invalid bgdb secret store schema.');
  }
  return parsed;
}

function writeSecretStore(store: SecretStoreFile): void {
  mkdirSync(path.dirname(secretsPath()), { recursive: true });
  writeFileSync(secretsPath(), `${JSON.stringify(store, null, 2)}\n`, { mode: 0o600 });
}

function toTargetView(target: StoredBgdbTarget, active?: string): BgdbTargetView {
  return {
    name: target.name,
    baseUrl: target.baseUrl,
    tenantId: target.tenantId,
    pathPrefix: target.pathPrefix,
    hasToken: target.hasToken,
    active: active === target.name,
    createdAt: target.createdAt,
    updatedAt: target.updatedAt,
  };
}

function targetsPath(): string {
  return path.join(getBgdbHome(), 'targets.json');
}

function secretsPath(): string {
  return path.join(getBgdbHome(), 'secrets.json');
}

function normalizeTargetName(value: string): string {
  const normalized = value.trim();
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(normalized)) {
    throw new BgngError(`Invalid bgdb target name: ${value}`);
  }
  return normalized;
}
