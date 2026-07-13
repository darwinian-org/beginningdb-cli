import { describe, it, expect } from 'vitest';
import { resolveOutputDir } from '../../src/utils/paths.js';

describe('resolveOutputDir', () => {
  const slug = 'my-video-abc123';
  const dateFolder = '2026-04-14';
  const defaultTranscriptsDir = '/home/user/.bgng/transcripts';

  it('uses default transcripts dir with nested structure when no flag provided', () => {
    const result = resolveOutputDir({ defaultTranscriptsDir, dateFolder, slug });
    expect(result).toBe('/home/user/.bgng/transcripts/2026-04-14/my-video-abc123');
  });

  it('uses output-dir directly (flat) when provided', () => {
    const result = resolveOutputDir({
      defaultTranscriptsDir,
      dateFolder,
      slug,
      outputDir: '/tmp/my-transcripts',
    });
    expect(result).toBe('/tmp/my-transcripts');
  });

  it('uses parent-dir with nested date/slug structure when parentDir is set', () => {
    const result = resolveOutputDir({
      defaultTranscriptsDir,
      dateFolder,
      slug,
      parentDir: '/tmp/my-transcripts',
    });
    expect(result).toBe('/tmp/my-transcripts/2026-04-14/my-video-abc123');
  });

  it('prefers outputDir over parentDir when both are present', () => {
    const result = resolveOutputDir({
      defaultTranscriptsDir,
      dateFolder,
      slug,
      outputDir: '/tmp/flat',
      parentDir: '/tmp/parent',
    });
    expect(result).toBe('/tmp/flat');
  });
});
