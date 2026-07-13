/**
 * Generates a URL-safe folder slug from a video title and video ID.
 *
 * Example: "How to Build a CLI Tool! (2026)" + "dQw4w9WgXcQ"
 *          → "how-to-build-a-cli-tool-2026-dQw4w9"
 */
export function generateSlug(title: string, videoId: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')   // remove non-alphanumeric (except spaces/hyphens)
    .replace(/\s+/g, '-')            // spaces → hyphens
    .replace(/-+/g, '-')             // collapse multiple hyphens
    .replace(/^-|-$/g, '')           // trim leading/trailing hyphens
    .slice(0, 50);                   // cap length

  const shortId = videoId.slice(0, 6);
  return `${slug}-${shortId}`;
}
