import { createHash } from 'node:crypto';
import { chmod, mkdir, mkdtemp, open, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { BgngError } from '../../types.js';
import {
  BEGINNINGDB_EXTENSION_RELEASE,
  type BeginningDbExtensionRelease,
} from './extension-release.js';

export { BEGINNINGDB_EXTENSION_RELEASE } from './extension-release.js';

const APPROVED_DOWNLOAD_HOSTS = new Set([
  'github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
]);
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

export interface AcquiredIdeVsix {
  vsixPath: string;
  source:
    | { kind: 'github-release'; version: string }
    | { kind: 'local-override'; version: string };
  cleanup(): Promise<void>;
}

export interface AcquireIdeVsixOptions {
  overridePath?: string;
  release?: BeginningDbExtensionRelease;
  fetch?: typeof fetch;
  makeTempDirectory?: () => Promise<string>;
}

export async function acquireIdeVsix(
  options: AcquireIdeVsixOptions = {},
): Promise<AcquiredIdeVsix> {
  const release = options.release ?? BEGINNINGDB_EXTENSION_RELEASE;
  const overridePath = options.overridePath ?? process.env['BGNG_IDE_VSIX_PATH'];
  if (overridePath) {
    try {
      if (!(await stat(overridePath)).isFile()) {
        throw new Error('not a file');
      }
    } catch {
      throw new BgngError(`Configured BeginningDB extension VSIX does not exist: ${overridePath}`);
    }
    return {
      vsixPath: overridePath,
      source: { kind: 'local-override', version: release.version },
      async cleanup() {},
    };
  }

  const fetchImpl = options.fetch ?? fetch;
  const temporaryDirectory = options.makeTempDirectory
    ? await options.makeTempDirectory()
    : await mkdtemp(path.join(tmpdir(), 'beginningdb-ide-vsix-'));
  await mkdir(temporaryDirectory, { recursive: true, mode: 0o700 });
  await chmod(temporaryDirectory, 0o700);
  const vsixPath = path.join(temporaryDirectory, release.fileName);

  try {
    const response = await fetchApprovedRelease(release.url, fetchImpl);
    if (!response.ok || !response.body) {
      throw new BgngError(
        `BeginningDB extension download failed with HTTP ${response.status}`,
      );
    }

    const digest = createHash('sha256');
    const file = await open(vsixPath, 'wx', 0o600);
    try {
      for await (const chunk of response.body) {
        const bytes = chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk);
        digest.update(bytes);
        await file.write(bytes);
      }
    } finally {
      await file.close();
    }

    if (digest.digest('hex') !== release.sha256) {
      throw new BgngError('BeginningDB extension checksum verification failed');
    }

    let cleaned = false;
    return {
      vsixPath,
      source: { kind: 'github-release', version: release.version },
      async cleanup() {
        if (!cleaned) {
          cleaned = true;
          await rm(temporaryDirectory, { recursive: true, force: true });
        }
      },
    };
  } catch (error) {
    await rm(temporaryDirectory, { recursive: true, force: true });
    if (error instanceof BgngError) {
      throw error;
    }
    throw new BgngError('BeginningDB extension download failed');
  }
}

async function fetchApprovedRelease(url: string, fetchImpl: typeof fetch): Promise<Response> {
  let currentUrl = new URL(url);
  for (let redirects = 0; redirects <= 5; redirects += 1) {
    assertApprovedUrl(currentUrl);
    const response = await fetchImpl(currentUrl, { redirect: 'manual' });
    if (!REDIRECT_STATUSES.has(response.status)) {
      return response;
    }
    const location = response.headers.get('location');
    if (!location || redirects === 5) {
      throw new BgngError('BeginningDB extension download exceeded the redirect limit');
    }
    currentUrl = new URL(location, currentUrl);
  }
  throw new BgngError('BeginningDB extension download exceeded the redirect limit');
}

function assertApprovedUrl(url: URL): void {
  if (url.protocol !== 'https:' || !APPROVED_DOWNLOAD_HOSTS.has(url.hostname)) {
    throw new BgngError(
      'BeginningDB extension download URL is not an approved HTTPS GitHub URL',
    );
  }
}
