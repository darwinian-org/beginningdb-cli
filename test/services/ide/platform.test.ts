import { describe, expect, it } from 'vitest';
import { resolveBgngExecutable } from '../../../src/services/ide/platform.js';

describe('resolveBgngExecutable', () => {
  it('prefers an explicit override path', () => {
    expect(
      resolveBgngExecutable({
        overridePath: '/custom/bgng',
        bundledPath: '/Applications/Beginning.app/Contents/Resources/bgng',
      })
    ).toBe('/custom/bgng');
  });

  it('falls back to the bundled path when no override is set', () => {
    expect(
      resolveBgngExecutable({
        bundledPath: '/Applications/Beginning.app/Contents/Resources/bgng',
      })
    ).toBe('/Applications/Beginning.app/Contents/Resources/bgng');
  });

  it('falls back to the system bgng command when no explicit path exists', () => {
    expect(resolveBgngExecutable({})).toBe('bgng');
  });
});
