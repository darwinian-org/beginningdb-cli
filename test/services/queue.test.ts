import { describe, it, expect } from 'vitest';
import { parseQueue, serializeQueue } from '../../src/services/queue.js';

const SAMPLE_QUEUE = `# BGNG Queue

## Pending

- https://www.youtube.com/watch?v=abc123
- https://youtu.be/def456

## Processed

- [x] https://www.youtube.com/watch?v=xyz000 — "Building CLI Tools" (2026-04-13)
- [x] https://www.youtube.com/watch?v=xyz001 — "TypeScript Tips" (2026-04-12)
`;

describe('parseQueue', () => {
  it('parses pending URLs', () => {
    const state = parseQueue(SAMPLE_QUEUE);
    expect(state.pending).toEqual([
      'https://www.youtube.com/watch?v=abc123',
      'https://youtu.be/def456',
    ]);
  });

  it('parses processed entries', () => {
    const state = parseQueue(SAMPLE_QUEUE);
    expect(state.processed).toHaveLength(2);
    expect(state.processed[0]).toEqual({
      url: 'https://www.youtube.com/watch?v=xyz000',
      title: 'Building CLI Tools',
      date: '2026-04-13',
    });
  });

  it('handles empty sections', () => {
    const empty = `# BGNG Queue\n\n## Pending\n\n## Processed\n`;
    const state = parseQueue(empty);
    expect(state.pending).toEqual([]);
    expect(state.processed).toEqual([]);
  });

  it('ignores malformed processed lines', () => {
    const bad = `# BGNG Queue\n\n## Pending\n\n## Processed\n\n- [x] not-a-valid-line\n`;
    const state = parseQueue(bad);
    expect(state.processed).toHaveLength(0);
  });

  it('handles empty string', () => {
    const state = parseQueue('');
    expect(state.pending).toEqual([]);
    expect(state.processed).toEqual([]);
  });
});

describe('serializeQueue', () => {
  it('round-trips through parse → serialize', () => {
    const state = parseQueue(SAMPLE_QUEUE);
    const serialized = serializeQueue(state);
    const reparsed = parseQueue(serialized);
    expect(reparsed.pending).toEqual(state.pending);
    expect(reparsed.processed).toEqual(state.processed);
  });

  it('produces correct pending format', () => {
    const serialized = serializeQueue({
      pending: ['https://youtu.be/test123'],
      processed: [],
    });
    expect(serialized).toContain('- https://youtu.be/test123');
  });

  it('produces correct processed format', () => {
    const serialized = serializeQueue({
      pending: [],
      processed: [{ url: 'https://youtu.be/abc', title: 'My Video', date: '2026-04-13' }],
    });
    expect(serialized).toContain('- [x] https://youtu.be/abc — "My Video" (2026-04-13)');
  });
});
