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
        'src/modules/auth/application/use-cases/iniciar-sesion.use-case.ts',
        'src/modules/auth/application/ports/intentos-inicio-sesion.ts',
        'src/modules/auth/infrastructure/acceso.module.ts',
        'src/modules/auth/infrastructure/security/redis-intentos-inicio-sesion.adapter.ts',
        'src/modules/catalogo/application/use-cases/listar-*.use-case.ts',
        'src/modules/catalogo/infrastructure/catalogo.module.ts',
        'src/modules/citas/application/ports/*.ts',
        'src/modules/citas/infrastructure/http/citas.controller.ts',
        'src/modules/citas/infrastructure/agendamiento.module.ts',
        'src/modules/citas/infrastructure/postgres/postgres-cita-adjunto.repository.ts',
        'src/modules/busqueda/application/use-cases/buscar-citas.use-case.ts',
        'src/modules/busqueda/domain/repositories/busqueda-citas.repository.ts',
        'src/modules/busqueda/infrastructure/busqueda.module.ts',
        'src/modules/busqueda/infrastructure/http/busqueda.controller.ts',
        'src/modules/busqueda/infrastructure/postgres/postgres-busqueda-citas.repository.ts',
        'src/shared/infrastructure/cache/redis.service.ts',
        'src/shared/infrastructure/cache/redis.module.ts',
        'src/shared/application/ports/cache-distribuida.ts',
        'src/shared/infrastructure/storage/minio-adjunto.adapter.ts',
      ],
      reporter: [['lcov', { projectRoot: '../../' }], 'text'],
      thresholds: { lines: 80 },
    },
  },
});
