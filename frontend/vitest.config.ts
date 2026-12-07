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
        'src/App.tsx',
        'src/components/organisms/EditorReceta.tsx',
        'src/components/organisms/TarjetaHorarioEspecialista.tsx',
        'src/components/organisms/FlujoAgendar.tsx',
        'src/components/organisms/PanelUsuariosAdmin.tsx',
        'src/components/organisms/TablaCitasSheets.tsx',
        'src/components/molecules/CalendarioMes.tsx',
        'src/components/molecules/FormProducto.tsx',
        'src/components/molecules/FormReposicion.tsx',
        'src/components/molecules/SelectorPeriodo.tsx',
        'src/pages/Administracion.tsx',
        'src/pages/Agenda.tsx',
        'src/pages/Inicio.tsx',
        'src/pages/Inventario.tsx',
        'src/pages/LoginPage.tsx',
        'src/layout/AppLayout.tsx',
        'src/services/adminService.ts',
        'src/services/authService.ts',
        'src/services/citasService.ts',
        'src/services/inventarioService.ts',
        'src/components/organisms/TablaInventario.tsx',
        'src/utils/periodos.ts',
        'src/utils/stock.ts',
        'src/utils/telefono.ts',
      ],
      reporter: [['lcov', { projectRoot: '../' }], 'text'],
      thresholds: {
        lines: 80,
      },
    },
  },
});
