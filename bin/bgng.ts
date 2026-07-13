#!/usr/bin/env node

// Load .env from the current working directory if present.
// Node 22 supports --env-file natively, but we also do a manual fallback
// so the binary works when called directly without the flag.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

function loadDotEnv(): void {
  const envPath = path.join(process.cwd(), '.env');
  if (!existsSync(envPath)) return;

  const lines = readFileSync(envPath, 'utf-8').split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    // Support KEY=value and KEY value (space-separated, as in the project .env)
    const eqIdx = trimmed.indexOf('=');
    const spIdx = trimmed.indexOf(' ');
    let key: string, value: string;

    if (eqIdx !== -1 && (spIdx === -1 || eqIdx < spIdx)) {
      key = trimmed.slice(0, eqIdx).trim();
      value = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
    } else if (spIdx !== -1) {
      key = trimmed.slice(0, spIdx).trim();
      value = trimmed.slice(spIdx + 1).trim().replace(/^["']|["']$/g, '');
    } else {
      continue;
    }

    if (key && !(key in process.env)) {
      process.env[key] = value;
    }
  }
}

loadDotEnv();

import { createCli } from '../src/cli.js';

createCli().runExit(process.argv.slice(2));
