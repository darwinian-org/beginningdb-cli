// ABOUTME: Tests for config reading, writing, and v1→v2 migration.
// ABOUTME: Covers the collections map and backward-compat migration from qmdCollectionName.

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { readConfig, writeConfig, createConfig, migrateConfig } from '../../src/services/config.js';

let tmpHome: string;

beforeEach(() => {
  tmpHome = path.join(tmpdir(), `bgng-test-${Date.now()}`);
  mkdirSync(tmpHome, { recursive: true });
  process.env['BGNG_HOME'] = tmpHome;
});

afterEach(() => {
  delete process.env['BGNG_HOME'];
  if (existsSync(tmpHome)) rmSync(tmpHome, { recursive: true, force: true });
});

describe('createConfig', () => {
  it('creates a v2 config with a collections map', () => {
    const cfg = createConfig('sk-test');
    expect(cfg.version).toBe(2);
    expect(typeof cfg.collections).toBe('object');
    expect('transcripts' in cfg.collections).toBe(true);
  });

  it('sets transcripts collection path inside BGNG_HOME', () => {
    const cfg = createConfig('sk-test');
    expect(cfg.collections['transcripts']!.path).toContain(tmpHome);
  });
});

describe('migrateConfig', () => {
  it('migrates a v1 config to v2 by building a collections map', () => {
    const v1 = {
      version: 1,
      apiKey: 'sk-old',
      transcriptLang: 'en',
      transcriptMode: 'auto' as const,
      qmdCollectionName: 'transcripts',
    };
    const v2 = migrateConfig(v1);
    expect(v2.version).toBe(2);
    expect(typeof v2.collections).toBe('object');
    expect('transcripts' in v2.collections).toBe(true);
  });

  it('returns a v2 config unchanged', () => {
    const v2 = createConfig('sk-test');
    const result = migrateConfig(v2);
    expect(result).toEqual(v2);
  });
});

describe('readConfig', () => {
  it('throws if no config file exists', () => {
    expect(() => readConfig()).toThrow();
  });

  it('auto-migrates a v1 config on read', () => {
    const v1 = {
      version: 1,
      apiKey: 'sk-v1',
      transcriptLang: 'en',
      transcriptMode: 'auto',
      qmdCollectionName: 'transcripts',
    };
    writeFileSync(path.join(tmpHome, 'config.json'), JSON.stringify(v1));
    const cfg = readConfig();
    expect(cfg.version).toBe(2);
    expect('transcripts' in cfg.collections).toBe(true);
  });

  it('reads a v2 config correctly', () => {
    const cfg = createConfig('sk-v2');
    writeConfig(cfg);
    const read = readConfig();
    expect(read.apiKey).toBe('sk-v2');
    expect(read.version).toBe(2);
  });
});
