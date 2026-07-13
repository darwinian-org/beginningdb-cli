// ABOUTME: Tests for GetCommand option presence and basic structure.
// ABOUTME: Integration behavior (real store lookup) is covered by manual testing.

import { describe, it, expect } from 'vitest';
import { GetCommand } from '../../src/commands/GetCommand.js';

describe('GetCommand options', () => {
  it('has a positional path-or-docid argument', () => {
    expect('pathOrDocid' in new GetCommand()).toBe(true);
  });

  it('has a --from option for line offset', () => {
    expect('from' in new GetCommand()).toBe(true);
  });

  it('has a --lines option for max lines', () => {
    expect('lines' in new GetCommand()).toBe(true);
  });

  it('has a --json flag', () => {
    expect('json' in new GetCommand()).toBe(true);
  });
});
