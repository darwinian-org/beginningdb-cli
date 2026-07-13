import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { BgngError } from '../../../src/types.js';
import {
  acquireIdeVsix,
  BEGINNINGDB_EXTENSION_RELEASE,
} from '../../../src/services/ide/vsix-download.js';

const roots: string[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

describe('BeginningDB extension release acquisition', () => {
  it('pins the exact public v0.1.0 artifact and digest', () => {
    expect(BEGINNINGDB_EXTENSION_RELEASE).toEqual({
      version: '0.1.0',
      fileName: 'beginningdb-cloudfs-0.1.0.vsix',
      url: 'https://github.com/iminds-io/beginningdb-vscode/releases/download/v0.1.0/beginningdb-cloudfs-0.1.0.vsix',
      sha256: '70a9d48f5d17162f0b4ee9baf245221aa7d8c707b3d3397e572724c43f72b81c',
    });
  });

  it('streams a matching release into a private temporary directory and cleans it', async () => {
    const bytes = new TextEncoder().encode('verified vsix bytes');
    const digest = createHash('sha256').update(bytes).digest('hex');
    const root = temporaryRoot();
    const artifact = await acquireIdeVsix({
      release: { ...BEGINNINGDB_EXTENSION_RELEASE, sha256: digest },
      fetch: vi.fn().mockResolvedValue(new Response(bytes, { status: 200 })),
      makeTempDirectory: async () => path.join(root, 'artifact'),
    });

    expect(readFileSync(artifact.vsixPath)).toEqual(Buffer.from(bytes));
    expect(statSync(path.dirname(artifact.vsixPath)).mode & 0o777).toBe(0o700);
    expect(artifact.source).toEqual({ kind: 'github-release', version: '0.1.0' });

    await artifact.cleanup();
    expect(existsSync(path.join(root, 'artifact'))).toBe(false);
  });

  it('deletes the temporary directory on checksum mismatch', async () => {
    const root = temporaryRoot();
    const artifactDir = path.join(root, 'artifact');

    await expect(
      acquireIdeVsix({
        fetch: vi.fn().mockResolvedValue(new Response('wrong bytes', { status: 200 })),
        makeTempDirectory: async () => artifactDir,
      }),
    ).rejects.toMatchObject<BgngError>({
      name: 'BgngError',
      message: 'BeginningDB extension checksum verification failed',
    });
    expect(existsSync(artifactDir)).toBe(false);
  });

  it.each([404, 500])('cleans up after an HTTP %s response', async status => {
    const root = temporaryRoot();
    const artifactDir = path.join(root, 'artifact');

    await expect(
      acquireIdeVsix({
        fetch: vi.fn().mockResolvedValue(new Response('unavailable', { status })),
        makeTempDirectory: async () => artifactDir,
      }),
    ).rejects.toBeInstanceOf(BgngError);
    expect(existsSync(artifactDir)).toBe(false);
  });

  it('cleans up after an interrupted response stream', async () => {
    const root = temporaryRoot();
    const artifactDir = path.join(root, 'artifact');
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('partial'));
        controller.error(new Error('connection interrupted'));
      },
    });

    await expect(
      acquireIdeVsix({
        fetch: vi.fn().mockResolvedValue(new Response(body, { status: 200 })),
        makeTempDirectory: async () => artifactDir,
      }),
    ).rejects.toBeInstanceOf(BgngError);
    expect(existsSync(artifactDir)).toBe(false);
  });

  it('rejects redirects away from approved HTTPS GitHub hosts', async () => {
    const fetch = vi.fn().mockResolvedValue(
      new Response(null, {
        status: 302,
        headers: { location: 'http://untrusted.example.com/release.vsix' },
      }),
    );

    await expect(acquireIdeVsix({ fetch })).rejects.toThrow(
      'BeginningDB extension download URL is not an approved HTTPS GitHub URL',
    );
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('uses BGNG_IDE_VSIX_PATH without network access', async () => {
    const root = temporaryRoot();
    const localPath = path.join(root, 'beginningdb-cloudfs-0.1.0.vsix');
    writeFileSync(localPath, 'local fixture');
    const fetch = vi.fn();

    const artifact = await acquireIdeVsix({ overridePath: localPath, fetch });

    expect(artifact).toMatchObject({
      vsixPath: localPath,
      source: { kind: 'local-override', version: '0.1.0' },
    });
    await artifact.cleanup();
    expect(existsSync(localPath)).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
  });
});

function temporaryRoot(): string {
  const root = mkdtempSync(path.join(tmpdir(), 'beginningdb-vsix-download-test-'));
  roots.push(root);
  return root;
}
