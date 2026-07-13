import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

export function resolvePackageVersion(moduleUrl = import.meta.url): string {
  const moduleDir = path.dirname(fileURLToPath(moduleUrl));
  const candidates = [
    path.resolve(moduleDir, '../package.json'),
    path.resolve(moduleDir, '../../package.json'),
  ];

  for (const candidate of candidates) {
    try {
      const manifest = JSON.parse(readFileSync(candidate, 'utf8')) as { version?: unknown };
      if (typeof manifest.version === 'string' && SEMVER.test(manifest.version)) {
        return manifest.version;
      }
    } catch (error) {
      const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
      if (code !== 'ENOENT') {
        throw new Error('BeginningDB CLI package version is missing or invalid', {
          cause: error,
        });
      }
    }
  }

  throw new Error('BeginningDB CLI package version is missing or invalid');
}

export const packageVersion = resolvePackageVersion();
