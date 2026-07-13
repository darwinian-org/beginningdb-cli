import { describe, expect, it } from 'vitest';
import { packagedForkTarget } from '../../../src/services/ide/packaged-app.js';

describe('packagedForkTarget', () => {
  it('uses bundled bgng by default and allows external override', () => {
    expect(
      packagedForkTarget({
        appPath: '/Applications/Beginning.app',
        bundledBgngPath: '/Applications/Beginning.app/Contents/Resources/bgng',
      })
    ).toEqual({
      target: 'packaged-fork',
      appPath: '/Applications/Beginning.app',
      bundledBgngPath: '/Applications/Beginning.app/Contents/Resources/bgng',
      allowExternalOverride: true,
    });
  });
});
