import { mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';

interface ExtensionManifestInput {
  publisher: string;
  name: string;
  version: string;
}

export function extensionInstallDirName(manifest: ExtensionManifestInput): string {
  return `${manifest.publisher}.${manifest.name}-${manifest.version}`;
}

export async function installVsix(input: {
  vsixPath: string;
  extensionsDir: string;
  manifest: ExtensionManifestInput;
  unzip: (vsixPath: string, targetDir: string) => Promise<void>;
}): Promise<string> {
  mkdirSync(input.extensionsDir, { recursive: true });

  const prefix = `${input.manifest.publisher}.${input.manifest.name}-`;
  for (const entry of await import('node:fs/promises').then(fs => fs.readdir(input.extensionsDir))) {
    if (entry.startsWith(prefix)) {
      rmSync(path.join(input.extensionsDir, entry), { recursive: true, force: true });
    }
  }

  const installPath = path.join(input.extensionsDir, extensionInstallDirName(input.manifest));
  mkdirSync(installPath, { recursive: true });
  await input.unzip(input.vsixPath, installPath);
  return installPath;
}
