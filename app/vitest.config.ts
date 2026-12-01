// Tests for the course app itself: `npm run app:test`.
// (Your exercises use the root vitest.config.ts.)
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  root: fileURLToPath(new URL('..', import.meta.url)),
  test: {
    include: ['app/**/*.test.ts'],
    environment: 'node',
    testTimeout: 20_000,
  },
});
