// ABOUTME: Tests that SearchCommand and QueryCommand expose the correct option sets.
// ABOUTME: Search uses BM25-only; query uses hybrid with intent/explain/no-rerank flags.

import { describe, it, expect } from 'vitest';
import { SearchCommand } from '../../src/commands/SearchCommand.js';
import { QueryCommand } from '../../src/commands/QueryCommand.js';

describe('SearchCommand options', () => {
  it('has a -c / --collection option', () => {
    expect('collection' in new SearchCommand()).toBe(true);
  });

  it('does not have an --intent option', () => {
    expect('intent' in new SearchCommand()).toBe(false);
  });

  it('does not have an --explain option', () => {
    expect('explain' in new SearchCommand()).toBe(false);
  });

  it('does not have a --no-rerank option', () => {
    expect('noRerank' in new SearchCommand()).toBe(false);
  });

  it('does not have a --min-score option', () => {
    expect('minScore' in new SearchCommand()).toBe(false);
  });
});

describe('QueryCommand options', () => {
  it('has a -c / --collection option', () => {
    expect('collection' in new QueryCommand()).toBe(true);
  });

  it('has an --intent option', () => {
    expect('intent' in new QueryCommand()).toBe(true);
  });

  it('has an --explain option', () => {
    expect('explain' in new QueryCommand()).toBe(true);
  });

  it('has a --no-rerank option', () => {
    expect('noRerank' in new QueryCommand()).toBe(true);
  });

  it('does not extend SearchCommand', () => {
    expect(QueryCommand.prototype instanceof SearchCommand).toBe(false);
  });
});
