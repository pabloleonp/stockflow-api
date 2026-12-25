import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://stockflow:stockflow_pass@localhost:5432/stockflow?schema=public',
      JWT_ACCESS_SECRET: 'test-access-secret-key-at-least-32-chars',
      JWT_REFRESH_SECRET: 'test-refresh-secret-key-at-least-32-chars',
    },
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      include: ['src/**/*.ts'],
      exclude: ['src/server.ts', 'src/docs/**'],
    },
  },
});
