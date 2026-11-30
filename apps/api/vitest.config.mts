import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.spec.ts'],
    clearMocks: true,
    restoreMocks: true,
    coverage: {
      provider: 'v8',
      include: [
        'src/app.module.ts',
        'src/modules/inventario/**/*.ts',
        'src/modules/citas/application/use-cases/**/*.ts',
      ],
      reporter: [['lcov', { projectRoot: '../../' }], 'text'],
      thresholds: { lines: 80 },
    },
  },
});
