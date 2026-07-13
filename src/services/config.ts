// ABOUTME: Config read/write with v1→v2 migration for the bgng workspace.
// ABOUTME: v2 replaces the single qmdCollectionName with a full collections map.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { getConfigPath, getTranscriptsDir, getNotesDir } from '../utils/paths.js';
import { type BgngConfig, type BgngConfigV1, ConfigError } from '../types.js';

/**
 * Migrates a persisted config object to the current version.
 * Safe to call on an already-current config.
 */
export function migrateConfig(raw: BgngConfig | BgngConfigV1 | object): BgngConfig {
  const r = raw as Record<string, unknown>;
  if ((r['version'] as number) === 2) return raw as BgngConfig;

  // v1 → v2: replace qmdCollectionName with a collections map
  const v1 = raw as BgngConfigV1;
  return {
    version: 2,
    apiKey: v1.apiKey,
    transcriptLang: v1.transcriptLang,
    transcriptMode: v1.transcriptMode,
    collections: {
      [v1.qmdCollectionName]: {
        path: getTranscriptsDir(),
        pattern: '**/*.md',
        includeByDefault: true,
      },
    },
  };
}

/**
 * Reads the config file from disk, auto-migrating older versions.
 * Throws ConfigError if the file doesn't exist or is malformed.
 */
export function readConfig(): BgngConfig {
  const configPath = getConfigPath();
  if (!existsSync(configPath)) {
    throw new ConfigError(
      'bgng is not initialized. Run `bgng init` to get started.'
    );
  }

  try {
    const raw = JSON.parse(readFileSync(configPath, 'utf-8')) as object;
    return migrateConfig(raw);
  } catch (err) {
    if (err instanceof ConfigError) throw err;
    throw new ConfigError(`Config file is malformed: ${configPath}`);
  }
}

/**
 * Returns the API key, preferring environment variables over config.
 * Checks BGNG_SUPADATA_API_KEY and SUPADATA_API_KEY (the .env convention).
 * Throws ConfigError if neither is set.
 */
export function resolveApiKey(config: BgngConfig): string {
  const envKey = process.env['BGNG_SUPADATA_API_KEY'] ?? process.env['SUPADATA_API_KEY'];
  if (envKey && envKey.trim()) return envKey.trim();

  if (config.apiKey && config.apiKey.trim()) return config.apiKey.trim();

  throw new ConfigError(
    'No SupaData API key found. Set BGNG_SUPADATA_API_KEY or run `bgng init`.'
  );
}

/**
 * Writes the config file to disk.
 */
export function writeConfig(config: BgngConfig): void {
  const configPath = getConfigPath();
  writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n', 'utf-8');
}

/**
 * Creates a fresh v2 config with the provided API key and default collections.
 */
export function createConfig(apiKey: string): BgngConfig {
  return {
    version: 2,
    apiKey,
    transcriptLang: 'en',
    transcriptMode: 'auto',
    collections: {
      transcripts: {
        path: getTranscriptsDir(),
        pattern: '**/*.md',
        includeByDefault: true,
      },
      notes: {
        path: getNotesDir(),
        pattern: '**/*.md',
        includeByDefault: true,
      },
    },
  };
}

/**
 * Returns true if the bgng workspace has been initialized.
 */
export function isInitialized(): boolean {
  return existsSync(getConfigPath());
}
