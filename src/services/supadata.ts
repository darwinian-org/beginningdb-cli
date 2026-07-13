import {
  type TranscriptResponse,
  type TranscriptJobResponse,
  type VideoMetadata,
} from '../types.js';

// ──────────────────────────────────────────────
// Error type
// ──────────────────────────────────────────────

export class SupadataError extends Error {
  constructor(public status: number, public body: string) {
    super(`SupaData API error ${status}: ${body}`);
    this.name = 'SupadataError';
  }
}

// ──────────────────────────────────────────────
// Rate limiter — token bucket (5 req / 10s)
// ──────────────────────────────────────────────

class RateLimiter {
  private timestamps: number[] = [];
  private readonly maxRequests: number;
  private readonly windowMs: number;

  constructor(maxRequests = 5, windowMs = 10_000) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
  }

  async acquire(): Promise<void> {
    const now = Date.now();
    this.timestamps = this.timestamps.filter(t => now - t < this.windowMs);

    if (this.timestamps.length >= this.maxRequests) {
      const waitUntil = this.timestamps[0]! + this.windowMs;
      await sleep(waitUntil - now);
    }

    this.timestamps.push(Date.now());
  }
}

// ──────────────────────────────────────────────
// Client
// ──────────────────────────────────────────────

export class SupadataClient {
  private readonly apiKey: string;
  private readonly baseUrl = 'https://api.supadata.ai/v1';
  private readonly rateLimiter = new RateLimiter();

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  /**
   * Fetches a timestamped transcript for the given YouTube URL.
   * Automatically polls for async jobs (HTTP 202).
   */
  async getTranscript(opts: {
    url: string;
    lang?: string;
    mode?: 'native' | 'auto' | 'generate';
  }): Promise<TranscriptResponse> {
    await this.rateLimiter.acquire();

    const params = new URLSearchParams({ url: opts.url });
    if (opts.lang) params.set('lang', opts.lang);
    if (opts.mode) params.set('mode', opts.mode);

    const res = await this.fetch(`/youtube/transcript?${params}`);

    if (res.status === 202) {
      const job = (await res.json()) as TranscriptJobResponse;
      return this.pollJob(job.jobId);
    }

    if (!res.ok) {
      const body = await res.text();
      throw new SupadataError(res.status, body);
    }

    return res.json() as Promise<TranscriptResponse>;
  }

  /**
   * Fetches video metadata (title, channel, duration, etc.).
   */
  async getVideoMetadata(url: string): Promise<VideoMetadata> {
    await this.rateLimiter.acquire();

    const params = new URLSearchParams({ id: url });
    const res = await this.fetch(`/youtube/video?${params}`);

    if (!res.ok) {
      throw new SupadataError(res.status, await res.text());
    }

    const raw = await res.json() as Record<string, unknown>;
    const channel = raw.channel as { id: string; name: string } | undefined;

    return {
      title: raw.title as string,
      description: raw.description as string,
      duration: raw.duration as number,
      viewCount: raw.viewCount as number,
      channelName: channel?.name ?? '',
      channelId: channel?.id ?? '',
      publishDate: (raw.uploadDate as string) ?? '',
      thumbnailUrl: (raw.thumbnail as string) ?? '',
      tags: (raw.tags as string[]) ?? [],
    };
  }

  // ── Private helpers ─────────────────────────────────────────────────────

  private async fetch(path: string): Promise<Response> {
    return globalThis.fetch(`${this.baseUrl}${path}`, {
      headers: { 'x-api-key': this.apiKey },
    });
  }

  private async pollJob(
    jobId: string,
    maxAttempts = 30
  ): Promise<TranscriptResponse> {
    for (let i = 0; i < maxAttempts; i++) {
      // Backoff: 2s, 4s, 6s, 8s, 10s, 10s, 10s, …
      const delayMs = 2000 * Math.min(i + 1, 5);
      await sleep(delayMs);

      const res = await this.fetch(`/transcript/${jobId}`);

      if (res.status === 200) {
        return res.json() as Promise<TranscriptResponse>;
      }

      if (res.status !== 202) {
        throw new SupadataError(res.status, await res.text());
      }
      // 202 = still processing, keep polling
    }

    throw new Error(
      `Transcript job ${jobId} timed out after ${maxAttempts} attempts`
    );
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// ──────────────────────────────────────────────
// Retry wrapper (3 retries with exponential backoff)
// ──────────────────────────────────────────────

export async function withRetry<T>(
  fn: () => Promise<T>,
  maxAttempts = 3
): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < maxAttempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      // Don't retry API errors (4xx) — only network-level failures
      if (err instanceof SupadataError && err.status < 500) throw err;
      if (i < maxAttempts - 1) {
        await sleep(1000 * 2 ** i); // 1s, 2s, 4s
      }
    }
  }
  throw lastErr;
}
