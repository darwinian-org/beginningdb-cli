// ABOUTME: Resolves which KbBackend a workspace uses, from the config's kb.backend setting.
// ABOUTME: Defaults to the local qmd backend; selects the remote BeginningDB backend when configured.

import { BgngError, type BgngConfig } from '../../types.js';
import { readConfig } from '../config.js';
import type { KbBackend } from './backend.js';
import { QmdBackend } from './qmd-backend.js';
import { BeginningDbBackend } from './beginningdb-backend.js';

export type KbBackendName = 'qmd' | 'beginningdb';

export function resolveKbBackend(config: BgngConfig): KbBackend {
  if (config.kb?.backend === 'beginningdb') {
    return new BeginningDbBackend({ target: config.kb.target });
  }
  return new QmdBackend();
}

/** Reads the workspace config and resolves the KB backend, with an optional command-line override. */
export function resolveConfiguredKbBackend(override?: string): KbBackend {
  const config = readConfig();
  if (override !== undefined) {
    if (override !== 'qmd' && override !== 'beginningdb') {
      throw new BgngError(`Unknown KB backend: ${override} (expected qmd or beginningdb)`);
    }
    return resolveKbBackend({ ...config, kb: { backend: override, target: config.kb?.target } });
  }
  return resolveKbBackend(config);
}
