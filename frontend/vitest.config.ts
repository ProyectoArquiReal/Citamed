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
      include: [
        'src/components/organisms/EditorReceta.tsx',
        'src/components/organisms/TarjetaHorarioEspecialista.tsx',
        'src/components/organisms/FlujoAgendar.tsx',
        'src/components/molecules/CalendarioMes.tsx',
        'src/services/inventarioService.ts',
        'src/utils/stock.ts',
      ],
      reporter: [['lcov', { projectRoot: '../' }], 'text'],
      thresholds: {
        lines: 80,
      },
    },
  },
});
