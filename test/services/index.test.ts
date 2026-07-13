// ABOUTME: Unit tests for the search service layer — result mapping and option shapes.
// ABOUTME: Tests pure functions only; qmd store interaction is tested via integration.

import { describe, it, expect } from 'vitest';
import { mapSearchResult, searchTranscriptsLex, getDocument } from '../../src/services/index.js';

describe('mapSearchResult', () => {
  it('maps displayPath to path', () => {
    const result = mapSearchResult({ displayPath: 'transcripts/foo', file: 'other', title: 'T', score: 0.9, bestChunk: 'text' });
    expect(result.path).toBe('transcripts/foo');
  });

  it('falls back to file when displayPath is absent', () => {
    const result = mapSearchResult({ file: 'transcripts/bar', title: 'T', score: 0.5, bestChunk: 'text' });
    expect(result.path).toBe('transcripts/bar');
  });

  it('returns empty string for path when both displayPath and file are absent', () => {
    const result = mapSearchResult({ title: 'T', score: 0.5, bestChunk: 'text' });
    expect(result.path).toBe('');
  });

  it('maps bestChunk to content', () => {
    const result = mapSearchResult({ bestChunk: 'the best chunk', score: 0.5 });
    expect(result.content).toBe('the best chunk');
  });

  it('falls back to body when bestChunk is absent', () => {
    const result = mapSearchResult({ body: 'full body text', score: 0.5 });
    expect(result.content).toBe('full body text');
  });

  it('returns empty string for content when neither bestChunk nor body present', () => {
    const result = mapSearchResult({ score: 0.5 });
    expect(result.content).toBe('');
  });

  it('defaults score to 0 when absent', () => {
    const result = mapSearchResult({ bestChunk: 'text' });
    expect(result.score).toBe(0);
  });

  it('maps title', () => {
    const result = mapSearchResult({ title: 'My Title', score: 0.8, bestChunk: 'text' });
    expect(result.title).toBe('My Title');
  });

  it('defaults title to empty string when absent', () => {
    const result = mapSearchResult({ score: 0.5 });
    expect(result.title).toBe('');
  });

  it('maps optional context field', () => {
    const result = mapSearchResult({ context: 'YouTube transcript: "Foo" by Bar', score: 0.5 });
    expect(result.context).toBe('YouTube transcript: "Foo" by Bar');
  });

  it('leaves context undefined when absent', () => {
    const result = mapSearchResult({ score: 0.5 });
    expect(result.context).toBeUndefined();
  });
});

describe('searchTranscriptsLex', () => {
  it('is exported as a function', () => {
    expect(typeof searchTranscriptsLex).toBe('function');
  });
});

describe('getDocument', () => {
  it('is exported as a function', () => {
    expect(typeof getDocument).toBe('function');
  });
});
