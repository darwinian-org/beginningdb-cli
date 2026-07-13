#!/usr/bin/env node

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const REQUIRED_PATHS = new Set([
  'package.json',
  'README.md',
  'LICENSE',
  'NOTICE',
  'dist/bin/bgng.js',
  'dist/bin/bgdb.js',
]);

export function validatePackResult(pack, readFile) {
  if (pack?.name !== '@beginningdb/cli' || pack?.version !== '0.1.0') {
    throw new Error(`Unexpected npm package identity: ${String(pack?.name)}@${String(pack?.version)}`);
  }
  if (!Array.isArray(pack.files)) {
    throw new Error('npm pack did not return a file list');
  }

  const seen = new Set();
  for (const file of pack.files) {
    const packagePath = String(file.path).replaceAll('\\', '/');
    if (
      packagePath.startsWith('/') ||
      /^[A-Za-z]:\//.test(packagePath) ||
      packagePath.split('/').includes('..')
    ) {
      throw new Error(`Unsafe npm package path: ${packagePath}`);
    }
    if (seen.has(packagePath.toLowerCase())) {
      throw new Error(`Duplicate npm package path: ${packagePath}`);
    }
    seen.add(packagePath.toLowerCase());

    const allowedRoot =
      REQUIRED_PATHS.has(packagePath) ||
      (packagePath.startsWith('dist/') && /\.(?:js|d\.ts)$/.test(packagePath));
    if (!allowedRoot || /(?:^|\/)(?:\.env(?:\..*)?|\.npmrc|\.git)(?:\/|$)/i.test(packagePath)) {
      throw new Error(`Forbidden npm package path: ${packagePath}`);
    }

    const content = readFile(packagePath);
    validatePublicContent(packagePath, content.toString('utf8'));
  }

  for (const required of REQUIRED_PATHS) {
    if (!seen.has(required.toLowerCase())) {
      throw new Error(`Missing required npm package path: ${required}`);
    }
  }

  for (const binary of ['dist/bin/bgng.js', 'dist/bin/bgdb.js']) {
    const record = pack.files.find(file => file.path === binary);
    if ((Number(record?.mode) & 0o777) !== 0o755) {
      throw new Error(`npm binary is not executable: ${binary}`);
    }
    if (!readFile(binary).toString('utf8').startsWith('#!/usr/bin/env node\n')) {
      throw new Error(`npm binary is missing its Node.js shebang: ${binary}`);
    }
  }
}

function validatePublicContent(packagePath, content) {
  if (/\/(?:Users|home)\/[^\s"']+|[A-Za-z]:\\Users\\/i.test(content)) {
    throw new Error(`Private path in npm package file: ${packagePath}`);
  }
  if (/\b(?:beginning-tools|source-export|apps\/gateway-worker|apps\/ide)\b/.test(content)) {
    throw new Error(`Private repository reference in npm package file: ${packagePath}`);
  }
  if (
    /-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----/.test(content) ||
    /\b(?:ghp|github_pat|npm)_[A-Za-z0-9_]{20,}\b/.test(content) ||
    /\bAKIA[0-9A-Z]{16}\b/.test(content) ||
    /\beyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/.test(content)
  ) {
    throw new Error(`Credential-shaped content in npm package file: ${packagePath}`);
  }
}

export function verifyPackage(root = process.cwd()) {
  const raw = execFileSync(
    'npm',
    ['pack', '--dry-run', '--json', '--ignore-scripts'],
    { cwd: root, encoding: 'utf8' },
  );
  const result = JSON.parse(raw);
  if (!Array.isArray(result) || result.length !== 1) {
    throw new Error('npm pack returned an unexpected result count');
  }
  const [pack] = result;
  validatePackResult(pack, packagePath => readFileSync(path.join(root, packagePath)));
  return {
    name: pack.name,
    version: pack.version,
    files: pack.files.length,
    packedBytes: pack.size,
    unpackedBytes: pack.unpackedSize,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = verifyPackage();
    process.stdout.write(
      `Verified npm package: ${result.name}@${result.version}, ${result.files} files, ${result.packedBytes} packed bytes, ${result.unpackedBytes} unpacked bytes\n`,
    );
  } catch (error) {
    process.stderr.write(`error: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}
