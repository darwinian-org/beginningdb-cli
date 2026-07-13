import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { BgngError } from '../../types.js';
import { getBgngHome } from '../../utils/paths.js';
import type { IdeRuntimeMetadata } from './types.js';

export function getIdeRuntimePath(): string {
  return path.join(getBgngHome(), 'ide', 'runtime.json');
}

export function readIdeRuntimeMetadata(): IdeRuntimeMetadata {
  const file = getIdeRuntimePath();
  if (!existsSync(file)) {
    return { cliContractVersion: 1 };
  }

  try {
    return JSON.parse(readFileSync(file, 'utf8')) as IdeRuntimeMetadata;
  } catch {
    throw new BgngError(`IDE runtime metadata is malformed: ${file}`);
  }
}

export function updateIdeRuntimeMetadata(metadata: IdeRuntimeMetadata): void {
  mkdirSync(path.dirname(getIdeRuntimePath()), { recursive: true });
  writeFileSync(getIdeRuntimePath(), `${JSON.stringify(metadata, null, 2)}\n`, 'utf8');
}
