export function packagedForkTarget(input: {
  appPath: string;
  bundledBgngPath: string;
}) {
  return {
    target: 'packaged-fork' as const,
    appPath: input.appPath,
    bundledBgngPath: input.bundledBgngPath,
    allowExternalOverride: true,
  };
}
