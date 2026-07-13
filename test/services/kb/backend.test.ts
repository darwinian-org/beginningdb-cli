// ABOUTME: Unit tests for KB backend resolution and capability profiles.
// ABOUTME: Verifies the qmd/beginningdb selection and that capabilities gate semantic search.

import { describe, it, expect } from 'vitest';
import { resolveKbBackend } from '../../../src/services/kb/resolve.js';
import { KbUnsupported } from '../../../src/services/kb/backend.js';
import type { BgngConfig } from '../../../src/types.js';

const baseConfig: BgngConfig = {
  version: 2,
  apiKey: '',
  transcriptLang: 'en',
  transcriptMode: 'auto',
  collections: {},
};

describe('resolveKbBackend', () => {
  it('defaults to the qmd backend when no kb config is set', () => {
    expect(resolveKbBackend(baseConfig).name).toBe('qmd');
  });

  it('defaults to the qmd backend when kb.backend is qmd', () => {
    expect(resolveKbBackend({ ...baseConfig, kb: { backend: 'qmd' } }).name).toBe('qmd');
  });

  it('selects the beginningdb backend when configured', () => {
    const backend = resolveKbBackend({ ...baseConfig, kb: { backend: 'beginningdb', target: 'kb-staging' } });
    expect(backend.name).toBe('beginningdb');
  });
});

describe('capabilities', () => {
  it('the qmd backend advertises semantic, rerank, and context', async () => {
    const caps = await resolveKbBackend(baseConfig).capabilities();
    expect(caps).toEqual({ semantic: true, rerank: true, context: true });
  });
  // The beginningdb backend's capabilities are probe-driven; that behavior is tested with an
  // injected fetch in beginningdb-backend.test.ts (no disk/network in this suite).
});

describe('KbUnsupported', () => {
  it('is an Error subclass', () => {
    expect(new KbUnsupported('nope')).toBeInstanceOf(Error);
  });
});
