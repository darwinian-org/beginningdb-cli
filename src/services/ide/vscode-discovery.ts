import path from 'node:path';

export function getVsCodeExtensionsDir(): string {
  return path.join(resolveHomeDir(), '.vscode', 'extensions');
}

export function findVsCodeAppBundle(
  deps: { exists: (candidate: string) => boolean } = { exists: () => false }
): string | undefined {
  const candidates = [
    '/Applications/Visual Studio Code.app',
    path.join(resolveHomeDir(), 'Applications', 'Visual Studio Code.app'),
  ];

  return candidates.find(candidate => deps.exists(candidate));
}

function resolveHomeDir(): string {
  return process.env['HOME'] ?? process.env['USERPROFILE'] ?? '';
}
