import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    globalSetup: ['./tests/setup/global-setup.ts'],

    // Testcontainers pulls and starts a real MongoDB on the first run.
    testTimeout: 30_000,
    hookTimeout: 180_000,

    env: {
      NODE_ENV: 'test',
      JWT_SECRET: 'test-secret',
    },
  },
});
