#!/usr/bin/env node

import { execFileSync } from 'node:child_process';
import { chmodSync, rmSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
rmSync(path.join(root, 'dist'), { recursive: true, force: true });
execFileSync(
  process.execPath,
  [path.join(root, 'node_modules', 'typescript', 'bin', 'tsc')],
  { cwd: root, stdio: 'inherit' },
);
chmodSync(path.join(root, 'dist', 'bin', 'bgng.js'), 0o755);
chmodSync(path.join(root, 'dist', 'bin', 'bgdb.js'), 0o755);
