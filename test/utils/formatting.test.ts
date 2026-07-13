import { describe, it, expect } from 'vitest';
import { stripFrontmatter, renderSearchResults } from '../../src/utils/formatting.js';
import type { SearchResult } from '../../src/services/index.js';

describe('stripFrontmatter', () => {
  it('removes YAML frontmatter delimited by ---', () => {
    const input = '---\ntitle: "Test"\nlang: en\n---\n\n# Title\n\nBody text here.';
    expect(stripFrontmatter(input)).toBe('# Title\n\nBody text here.');
  });

  it('returns text unchanged when no frontmatter is present', () => {
    const input = 'Just plain text with no frontmatter.';
    expect(stripFrontmatter(input)).toBe('Just plain text with no frontmatter.');
  });

  it('handles empty string', () => {
    expect(stripFrontmatter('')).toBe('');
  });

  it('strips leading whitespace after frontmatter', () => {
    const input = '---\nfoo: bar\n---\n\n\n  Content starts here.';
    expect(stripFrontmatter(input)).toBe('Content starts here.');
  });
});

describe('renderSearchResults', () => {
  function capture(fn: (out: NodeJS.WritableStream) => void): string {
    let buf = '';
    const out = { write: (s: string) => { buf += s; } } as unknown as NodeJS.WritableStream;
    fn(out);
    return buf;
  }

  const RESULTS: SearchResult[] = [
    { path: 'transcripts/2026/foo', title: 'Foo Talk', score: 0.95, content: 'Some body text here.', context: 'YouTube: "Foo Talk"' },
    { path: 'transcripts/2026/bar', title: 'Bar Talk', score: 0.7, content: 'Another result.', context: undefined },
  ];

  it('prints a count header for the query', () => {
    const out = capture(o => renderSearchResults(RESULTS, 'foo', { json: false, full: false }, o));
    expect(out).toContain('2 result(s)');
    expect(out).toContain('"foo"');
  });

  it('uses context as heading when present', () => {
    const out = capture(o => renderSearchResults(RESULTS, 'foo', { json: false, full: false }, o));
    expect(out).toContain('YouTube: "Foo Talk"');
  });

  it('falls back to title when context is absent', () => {
    const out = capture(o => renderSearchResults(RESULTS, 'foo', { json: false, full: false }, o));
    expect(out).toContain('Bar Talk');
  });

  it('shows a truncated snippet by default', () => {
    const longResult: SearchResult[] = [
      { path: 'p', title: 'T', score: 0.5, content: 'A'.repeat(400), context: undefined },
    ];
    const out = capture(o => renderSearchResults(longResult, 'q', { json: false, full: false }, o));
    expect(out).toContain('…');
  });

  it('shows full content when full=true', () => {
    const longResult: SearchResult[] = [
      { path: 'p', title: 'T', score: 0.5, content: 'A'.repeat(400), context: undefined },
    ];
    const out = capture(o => renderSearchResults(longResult, 'q', { json: false, full: true }, o));
    expect(out).not.toContain('…');
    expect(out).toContain('A'.repeat(400));
  });

  it('outputs JSON when json=true', () => {
    const out = capture(o => renderSearchResults(RESULTS, 'foo', { json: true, full: false }, o));
    const parsed = JSON.parse(out);
    expect(Array.isArray(parsed)).toBe(true);
    expect(parsed).toHaveLength(2);
  });

  it('prints a no-results message when results is empty', () => {
    const out = capture(o => renderSearchResults([], 'foo', { json: false, full: false }, o));
    expect(out).toContain('No results');
    expect(out).toContain('foo');
  });

  it('strips YAML frontmatter from content before rendering', () => {
    const withFrontmatter: SearchResult[] = [
      { path: 'p', title: 'T', score: 0.5, content: '---\ntitle: X\n---\nReal content.', context: undefined },
    ];
    const out = capture(o => renderSearchResults(withFrontmatter, 'q', { json: false, full: false }, o));
    expect(out).toContain('Real content.');
    expect(out).not.toContain('title: X');
  });
});
