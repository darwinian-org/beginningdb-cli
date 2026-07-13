// ABOUTME: Tests for ReindexCommand option presence.
// ABOUTME: Actual store calls (update + embed) covered by manual testing.

import { describe, it, expect } from 'vitest';
import { ReindexCommand } from '../../src/commands/ReindexCommand.js';

describe('ReindexCommand options', () => {
  it('has a --force flag', () => {
    expect('force' in new ReindexCommand()).toBe(true);
  });

  it('has a -c / --collection option', () => {
    expect('collection' in new ReindexCommand()).toBe(true);
  });
});
