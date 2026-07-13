// ABOUTME: Tests for ContextCommand subcommands — list, set, remove, global.
// ABOUTME: Tests option presence; real store calls are covered by manual testing.

import { describe, it, expect } from 'vitest';
import {
  ContextListCommand,
  ContextSetCommand,
  ContextRemoveCommand,
  ContextGlobalCommand,
} from '../../src/commands/ContextCommand.js';

describe('ContextListCommand', () => {
  it('has a --json flag', () => {
    expect('json' in new ContextListCommand()).toBe(true);
  });
});

describe('ContextSetCommand', () => {
  it('has a collection argument', () => {
    expect('collection' in new ContextSetCommand()).toBe(true);
  });

  it('has a path argument', () => {
    expect('contextPath' in new ContextSetCommand()).toBe(true);
  });

  it('has a text argument', () => {
    expect('text' in new ContextSetCommand()).toBe(true);
  });
});

describe('ContextRemoveCommand', () => {
  it('has a collection argument', () => {
    expect('collection' in new ContextRemoveCommand()).toBe(true);
  });

  it('has a path argument', () => {
    expect('contextPath' in new ContextRemoveCommand()).toBe(true);
  });
});

describe('ContextGlobalCommand', () => {
  it('has an optional text argument', () => {
    expect('text' in new ContextGlobalCommand()).toBe(true);
  });
});
