import { existsSync } from 'node:fs';
import path from 'node:path';
import { BgngError } from '../../types.js';
import { BEGINNINGDB_EXTENSION_RELEASE } from './extension-release.js';
import { updateIdeRuntimeMetadata } from './runtime-metadata.js';
import {
  acquireIdeVsix,
  type AcquiredIdeVsix,
} from './vsix-download.js';
import { getVsCodeExtensionsDir } from './vscode-discovery.js';
import { extensionInstallDirName, installVsix } from './vsix.js';

export async function installIdeVsix(input: {
  vsixPath: string;
  extensionsDir?: string;
  runtimePath?: string;
  writeRuntimeMetadata?: typeof updateIdeRuntimeMetadata;
  unzip?: (vsixPath: string, targetDir: string) => Promise<void>;
}): Promise<string> {
  const extensionsDir = input.extensionsDir ?? getVsCodeExtensionsDir();
  const writeRuntimeMetadata = input.writeRuntimeMetadata ?? updateIdeRuntimeMetadata;
  const unzip = input.unzip ?? unzipVsix;

  const manifest = parseVsixManifest(input.vsixPath);
  const installPath = await installVsix({
    vsixPath: input.vsixPath,
    extensionsDir,
    manifest,
    unzip,
  });

  writeRuntimeMetadata({
    cliContractVersion: 1,
    selectedTarget: 'stock-vscode',
  });

  return installPath;
}

export async function repairIdeInstall(input: {
  extensionsDir: string;
  expectedInstallDir: string;
  install: () => Promise<string>;
}): Promise<string> {
  if (existsSync(input.expectedInstallDir)) {
    return input.expectedInstallDir;
  }

  return input.install();
}

export async function installAcquiredIdeVsix(input: {
  extensionsDir?: string;
  acquire?: () => Promise<AcquiredIdeVsix>;
  install?: (input: { vsixPath: string; extensionsDir?: string }) => Promise<string>;
} = {}): Promise<{
  installPath: string;
  source: AcquiredIdeVsix['source'];
}> {
  const artifact = await (input.acquire ?? acquireIdeVsix)();
  try {
    const installPath = await (input.install ?? installIdeVsix)({
      vsixPath: artifact.vsixPath,
      ...(input.extensionsDir ? { extensionsDir: input.extensionsDir } : {}),
    });
    return { installPath, source: artifact.source };
  } finally {
    await artifact.cleanup();
  }
}

export function expectedCurrentInstallDir(extensionsDir: string): string {
  return expectedInstallDirForVsix(BEGINNINGDB_EXTENSION_RELEASE.fileName, extensionsDir);
}

function parseVsixManifest(vsixPath: string) {
  const match = /([^/]+)-(\d+\.\d+\.\d+)\.vsix$/.exec(vsixPath);
  if (!match) {
    throw new BgngError(`Unable to determine VSIX manifest from path: ${vsixPath}`);
  }

  return {
    publisher: 'beginningdb',
    name: match[1],
    version: match[2],
  };
}

async function unzipVsix(vsixPath: string, targetDir: string): Promise<void> {
  const { execFile } = await import('node:child_process');
  const { promisify } = await import('node:util');
  const execFileAsync = promisify(execFile);
  await execFileAsync('unzip', ['-q', vsixPath, '-d', targetDir]);
}

export function expectedInstallDirForVsix(vsixPath: string, extensionsDir: string): string {
  const manifest = parseVsixManifest(vsixPath);
  return path.join(extensionsDir, extensionInstallDirName(manifest));
}
