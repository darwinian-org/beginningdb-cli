// ABOUTME: Tests for ImportCommand option presence and structure.
// ABOUTME: Real file-copy and indexing behavior covered by manual testing.

import { describe, it, expect } from 'vitest';
import { ImportCommand } from '../../src/commands/ImportCommand.js';

describe('ImportCommand options', () => {
  it('has a positional path argument', () => {
    expect('importPath' in new ImportCommand()).toBe(true);
  });

  it('has a --collection option', () => {
    expect('collection' in new ImportCommand()).toBe(true);
  });

  it('has a --pattern option', () => {
    expect('pattern' in new ImportCommand()).toBe(true);
  });

  it('has a --context option', () => {
    expect('contextText' in new ImportCommand()).toBe(true);
  });

  it('has a --no-index flag', () => {
    expect('noIndex' in new ImportCommand()).toBe(true);
  });
});
