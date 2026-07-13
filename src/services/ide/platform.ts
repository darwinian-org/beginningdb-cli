export function resolveBgngExecutable(input: {
  overridePath?: string;
  bundledPath?: string;
}): string {
  return input.overridePath ?? input.bundledPath ?? 'bgng';
}
