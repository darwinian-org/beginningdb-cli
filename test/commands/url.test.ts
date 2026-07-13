// ABOUTME: Tests for UrlCommand option presence and structure.
// ABOUTME: Real fetch/index/mutual-exclusion behavior covered by manual testing.

import { describe, it, expect } from 'vitest';
import { UrlCommand } from '../../src/commands/UrlCommand.js';

describe('UrlCommand options', () => {
  it('has a positional url argument', () => {
    expect('url' in new UrlCommand()).toBe(true);
  });

  it('has an --output-dir option (flat dump)', () => {
    expect('outputDir' in new UrlCommand()).toBe(true);
  });

  it('has an --into option (parent dir with date/slug nesting)', () => {
    expect('into' in new UrlCommand()).toBe(true);
  });

  it('no longer exposes a --nested option', () => {
    expect('nested' in new UrlCommand()).toBe(false);
  });
});
