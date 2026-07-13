/**
 * Extracts an 11-character YouTube video ID from any common URL format,
 * or from a bare video ID string.
 *
 * Returns null if the input doesn't match any recognized format.
 */
export function extractVideoId(input: string): string | null {
  const patterns = [
    // Standard watch URL (handles extra query params like &t=120)
    /(?:youtube\.com\/watch\?.*v=)([a-zA-Z0-9_-]{11})/,
    // Short URL
    /(?:youtu\.be\/)([a-zA-Z0-9_-]{11})/,
    // Embed URL
    /(?:youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
    // Shorts URL
    /(?:youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/,
    // Live URL
    /(?:youtube\.com\/live\/)([a-zA-Z0-9_-]{11})/,
    // Just the video ID (bare)
    /^([a-zA-Z0-9_-]{11})$/,
  ];

  for (const pattern of patterns) {
    const match = input.match(pattern);
    if (match) return match[1];
  }

  return null;
}

/**
 * Returns true if the input looks like a YouTube URL (not necessarily valid).
 */
export function isYouTubeUrl(input: string): boolean {
  return /youtube\.com|youtu\.be/.test(input);
}

/**
 * Normalizes a YouTube URL to the standard watch format.
 * Useful for deduplication and as the canonical URL passed to SupaData.
 */
export function normalizeYouTubeUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${videoId}`;
}
