// ABOUTME: Tests for CollectionCommand subcommands — list, add, remove.
// ABOUTME: Tests option presence on instances; integration covered by e2e.

import { describe, it, expect } from 'vitest';
import { CollectionListCommand, CollectionAddCommand, CollectionRemoveCommand } from '../../src/commands/CollectionCommand.js';

describe('CollectionListCommand', () => {
  it('has a --json option', () => {
    expect('json' in new CollectionListCommand()).toBe(true);
  });
});

describe('CollectionAddCommand', () => {
  it('has a name positional argument', () => {
    expect('name' in new CollectionAddCommand()).toBe(true);
  });

  it('has a path positional argument', () => {
    expect('collectionPath' in new CollectionAddCommand()).toBe(true);
  });

  it('has an optional --pattern option', () => {
    expect('pattern' in new CollectionAddCommand()).toBe(true);
  });
});

describe('CollectionRemoveCommand', () => {
  it('has a name positional argument', () => {
    expect('name' in new CollectionRemoveCommand()).toBe(true);
  });
});
