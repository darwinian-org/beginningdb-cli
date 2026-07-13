// ABOUTME: Vitest configuration for the bgng CLI test suite.
// ABOUTME: Patches clipanion's platform directory import for Node ESM compatibility.

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    server: {
      deps: {
        // clipanion v3.2.x uses a bare directory import for its platform module
        // which Node ESM does not support. Bundling it through Vite resolves it.
        inline: ['clipanion'],
      },
    },
  },
});
