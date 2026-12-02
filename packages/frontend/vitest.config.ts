import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Keep unit tests hermetic from developer `.env.local` files (which set
  // VITE_API_URL=http://localhost:8787 for local dev, unlike clean CI checkouts).
  envPrefix: '__VITEST_NO_DOTENV__',
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    restoreMocks: true,
  },
});
