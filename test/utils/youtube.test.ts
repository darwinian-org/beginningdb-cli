import { describe, it, expect } from 'vitest';
import { extractVideoId, isYouTubeUrl, normalizeYouTubeUrl } from '../../src/utils/youtube.js';

const VIDEO_ID = 'dQw4w9WgXcQ';

describe('extractVideoId', () => {
  it('handles standard watch URL', () => {
    expect(extractVideoId(`https://www.youtube.com/watch?v=${VIDEO_ID}`)).toBe(VIDEO_ID);
  });

  it('handles watch URL with extra params', () => {
    expect(extractVideoId(`https://www.youtube.com/watch?v=${VIDEO_ID}&t=120`)).toBe(VIDEO_ID);
  });

  it('handles watch URL with leading params', () => {
    expect(extractVideoId(`https://www.youtube.com/watch?feature=shared&v=${VIDEO_ID}`)).toBe(VIDEO_ID);
  });

  it('handles short URL', () => {
    expect(extractVideoId(`https://youtu.be/${VIDEO_ID}`)).toBe(VIDEO_ID);
  });

  it('handles embed URL', () => {
    expect(extractVideoId(`https://youtube.com/embed/${VIDEO_ID}`)).toBe(VIDEO_ID);
  });

  it('handles shorts URL', () => {
    expect(extractVideoId(`https://www.youtube.com/shorts/${VIDEO_ID}`)).toBe(VIDEO_ID);
  });

  it('handles live URL', () => {
    expect(extractVideoId(`https://www.youtube.com/live/${VIDEO_ID}`)).toBe(VIDEO_ID);
  });

  it('handles bare video ID', () => {
    expect(extractVideoId(VIDEO_ID)).toBe(VIDEO_ID);
  });

  it('returns null for non-YouTube URL', () => {
    expect(extractVideoId('https://vimeo.com/123456')).toBeNull();
  });

  it('returns null for random string', () => {
    expect(extractVideoId('not-a-youtube-url')).toBeNull();
  });

  it('returns null for empty string', () => {
    expect(extractVideoId('')).toBeNull();
  });
});

describe('isYouTubeUrl', () => {
  it('returns true for youtube.com URLs', () => {
    expect(isYouTubeUrl(`https://www.youtube.com/watch?v=${VIDEO_ID}`)).toBe(true);
  });

  it('returns true for youtu.be URLs', () => {
    expect(isYouTubeUrl(`https://youtu.be/${VIDEO_ID}`)).toBe(true);
  });

  it('returns false for other URLs', () => {
    expect(isYouTubeUrl('https://vimeo.com/123456')).toBe(false);
  });
});

describe('normalizeYouTubeUrl', () => {
  it('produces standard watch URL', () => {
    expect(normalizeYouTubeUrl(VIDEO_ID)).toBe(`https://www.youtube.com/watch?v=${VIDEO_ID}`);
  });
});
