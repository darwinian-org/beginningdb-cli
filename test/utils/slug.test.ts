import { describe, it, expect } from 'vitest';
import { generateSlug } from '../../src/utils/slug.js';

describe('generateSlug', () => {
  it('basic title', () => {
    expect(generateSlug('How to Build a CLI Tool', 'dQw4w9WgXcQ')).toBe('how-to-build-a-cli-tool-dQw4w9');
  });

  it('title with special characters', () => {
    expect(generateSlug('How to Build a CLI Tool! (2026)', 'dQw4w9WgXcQ')).toBe(
      'how-to-build-a-cli-tool-2026-dQw4w9'
    );
  });

  it('strips non-alphanumeric chars', () => {
    expect(generateSlug('React & TypeScript: The Complete Guide', 'abc123ABCD1')).toBe(
      'react-typescript-the-complete-guide-abc123'
    );
  });

  it('collapses multiple spaces/hyphens', () => {
    expect(generateSlug('Hello   World---Test', 'abc123ABCD1')).toBe('hello-world-test-abc123');
  });

  it('caps slug at 50 chars before appending short ID', () => {
    const longTitle = 'a'.repeat(60);
    const slug = generateSlug(longTitle, 'abc123ABCD1');
    const titlePart = slug.replace(/-abc123$/, '');
    expect(titlePart.length).toBeLessThanOrEqual(50);
    expect(slug.endsWith('-abc123')).toBe(true);
  });

  it('handles empty title gracefully', () => {
    const slug = generateSlug('', 'abc123ABCD1');
    expect(slug).toBe('-abc123');
  });

  it('uses first 6 chars of video ID', () => {
    expect(generateSlug('Test', 'ABCDEFGHIJK')).toBe('test-ABCDEF');
  });
});
