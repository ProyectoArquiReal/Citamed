import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['./test/setup.ts'],
    clearMocks: true,
    restoreMocks: true,
    coverage: {
      provider: 'v8',
      include: ['src/components/organisms/FlujoAgendar.tsx'],
      reporter: [['lcov', { projectRoot: '../' }], 'text'],
      thresholds: {
        lines: 80,
      },
    },
  },
});
