import { describe, it, expect } from 'vitest';
import {
  formatTranscriptMarkdown,
  formatTranscriptPlainText,
  formatTimestamp,
} from '../../src/services/transcript.js';
import type { TranscriptChunk, VideoMetadata } from '../../src/types.js';

const MOCK_META: VideoMetadata = {
  title: 'How to Build a CLI Tool',
  description: 'A tutorial on building CLI tools.',
  duration: 300,
  viewCount: 1000,
  channelName: 'TestChannel',
  channelId: 'UC123',
  publishDate: '2026-01-01',
  thumbnailUrl: 'https://example.com/thumb.jpg',
  tags: ['cli', 'typescript'],
};

const MOCK_CHUNKS: TranscriptChunk[] = [
  { text: 'Hello world.', offset: 0, duration: 5000, lang: 'en' },
  { text: 'This is a test.', offset: 5000, duration: 5000, lang: 'en' },
  { text: 'Two minutes later.', offset: 120_000, duration: 5000, lang: 'en' },
  { text: 'Still going.', offset: 125_000, duration: 5000, lang: 'en' },
];

describe('formatTranscriptMarkdown', () => {
  it('includes YAML frontmatter', () => {
    const md = formatTranscriptMarkdown(MOCK_CHUNKS, MOCK_META, 'https://youtu.be/abc');
    expect(md).toContain('---');
    expect(md).toContain('title: "How to Build a CLI Tool"');
    expect(md).toContain('url: https://youtu.be/abc');
    expect(md).toContain('channel: TestChannel');
    expect(md).toContain('duration: 300');
    expect(md).toContain('lang: en');
  });

  it('includes H1 title', () => {
    const md = formatTranscriptMarkdown(MOCK_CHUNKS, MOCK_META, 'https://youtu.be/abc');
    expect(md).toContain('# How to Build a CLI Tool');
  });

  it('creates H2 timestamp headings at 2-minute boundaries', () => {
    const md = formatTranscriptMarkdown(MOCK_CHUNKS, MOCK_META, 'https://youtu.be/abc');
    expect(md).toContain('## [00:00]');
    expect(md).toContain('## [02:00]');
  });

  it('groups chunks under correct timestamp sections', () => {
    const md = formatTranscriptMarkdown(MOCK_CHUNKS, MOCK_META, 'https://youtu.be/abc');
    expect(md).toContain('Hello world');
    expect(md).toContain('Two minutes later');
  });

  it('escapes double quotes in title', () => {
    const metaWithQuotes = { ...MOCK_META, title: 'The "Complete" Guide' };
    const md = formatTranscriptMarkdown(MOCK_CHUNKS, metaWithQuotes, 'https://youtu.be/abc');
    expect(md).toContain('title: "The \\"Complete\\" Guide"');
  });

  it('handles empty chunks array', () => {
    const md = formatTranscriptMarkdown([], MOCK_META, 'https://youtu.be/abc');
    expect(md).toContain('---');
    expect(md).toContain('# How to Build a CLI Tool');
  });

  it('joins chunks within a section with spaces, not newlines', () => {
    const md = formatTranscriptMarkdown(MOCK_CHUNKS, MOCK_META, 'https://youtu.be/abc');
    // Chunks in the same 2-minute bucket should flow as prose
    expect(md).toContain('Hello world. This is a test.');
    // Chunks should NOT be on separate lines
    expect(md).not.toMatch(/Hello world\.\n\s*This is a test\./);
  });

  it('carries a sentence across a bucket boundary to keep it intact', () => {
    // Simulates real data: "sharp analysis. His 2002.com," at 115s,
    // then "how America lost" at 120s (crosses the 2-min boundary).
    // The incomplete sentence should carry into the [00:00] section.
    const chunks: TranscriptChunk[] = [
      { text: 'First sentence here.', offset: 0, duration: 5000, lang: 'en' },
      { text: 'Start of second sentence,', offset: 115_000, duration: 3000, lang: 'en' },
      { text: 'which finishes here.', offset: 121_000, duration: 3000, lang: 'en' },
      { text: 'Third sentence begins.', offset: 125_000, duration: 5000, lang: 'en' },
    ];
    const md = formatTranscriptMarkdown(chunks, MOCK_META, 'https://youtu.be/abc');

    // The incomplete sentence should be kept together in [00:00]
    expect(md).toContain('Start of second sentence, which finishes here.');

    // The [02:00] section should start with the next complete thought
    const sections = md.split(/^## /m);
    const section02 = sections.find(s => s.startsWith('[02:00]'));
    expect(section02).toBeDefined();
    expect(section02).toContain('Third sentence begins.');
    expect(section02).not.toContain('which finishes here.');
  });

  it('force-flushes after carrying too many chunks past a boundary', () => {
    // If there's no sentence-ending punctuation for many chunks past the
    // boundary, we should still eventually flush to avoid unbounded drift.
    // maxCarry is 20, so we need >20 chunks without punctuation past the boundary.
    const chunks: TranscriptChunk[] = [
      { text: 'Intro sentence.', offset: 0, duration: 5000, lang: 'en' },
      { text: 'no ending punct', offset: 115_000, duration: 3000, lang: 'en' },
      ...Array.from({ length: 22 }, (_, i) => ({
        text: `word${i}`,
        offset: 121_000 + i * 2000,
        duration: 2000,
        lang: 'en',
      })),
      { text: 'finally a sentence.', offset: 300_000, duration: 3000, lang: 'en' },
    ];
    const md = formatTranscriptMarkdown(chunks, MOCK_META, 'https://youtu.be/abc');

    // Should still have at least two sections, not one giant one
    const headings = md.match(/^## \[/gm) ?? [];
    expect(headings.length).toBeGreaterThanOrEqual(2);
  });

  it('respects custom interval', () => {
    const md = formatTranscriptMarkdown(MOCK_CHUNKS, MOCK_META, 'https://youtu.be/abc', 60_000);
    expect(md).toContain('## [00:00]');
    expect(md).toContain('## [02:00]');
  });
});

describe('formatTranscriptPlainText', () => {
  it('joins chunks with spaces', () => {
    const txt = formatTranscriptPlainText(MOCK_CHUNKS);
    expect(txt).toBe('Hello world. This is a test. Two minutes later. Still going.');
  });

  it('handles empty array', () => {
    expect(formatTranscriptPlainText([])).toBe('');
  });

  it('normalizes whitespace', () => {
    const chunks: TranscriptChunk[] = [
      { text: '  hello   ', offset: 0, duration: 1000, lang: 'en' },
      { text: '   world  ', offset: 1000, duration: 1000, lang: 'en' },
    ];
    expect(formatTranscriptPlainText(chunks)).toBe('hello world');
  });
});

describe('formatTimestamp', () => {
  it('formats 0ms as 00:00', () => {
    expect(formatTimestamp(0)).toBe('00:00');
  });

  it('formats 120000ms as 02:00', () => {
    expect(formatTimestamp(120_000)).toBe('02:00');
  });

  it('formats 3661000ms as HH:MM:SS', () => {
    expect(formatTimestamp(3_661_000)).toBe('01:01:01');
  });

  it('uses HH:MM:SS for videos >= 1 hour', () => {
    expect(formatTimestamp(3_600_000)).toBe('01:00:00');
  });
});
