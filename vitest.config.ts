import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      { test: { name: 'unit', include: ['test/**/*.test.ts'], exclude: ['test/smoke/**'] } },
      { test: { name: 'smoke', include: ['test/smoke/**/*.test.ts'], testTimeout: 180_000 } },
    ],
  },
});
