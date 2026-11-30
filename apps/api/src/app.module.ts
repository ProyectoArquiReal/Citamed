import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { DatabaseService } from './shared/database/database.service';
import { JwtAuthGuard } from './shared/auth/jwt-auth.guard';
import { HealthController } from './modules/health/health.controller';
import { AuthController } from './modules/auth/auth.controller';
import { AuthService } from './modules/auth/auth.service';
import { CatalogController } from './modules/catalog/catalog.controller';
import { CatalogService } from './modules/catalog/catalog.service';
import { CitasController } from './modules/citas/citas.controller';
import { CitasService } from './modules/citas/citas.service';
import { ConfigurarRecetaUseCase } from './modules/inventario/application/configurar-receta.use-case';
import { GestionarStockCitaUseCase } from './modules/inventario/application/gestionar-stock-cita.use-case';
import { ListarInsumosUseCase } from './modules/inventario/application/listar-insumos.use-case';
import { ObtenerRecetaUseCase } from './modules/inventario/application/obtener-receta.use-case';
import { ReponerInsumoUseCase } from './modules/inventario/application/reponer-insumo.use-case';
import { INVENTARIO_REPOSITORY } from './modules/inventario/application/inventario.tokens';
import { InventarioController } from './modules/inventario/infrastructure/http/inventario.controller';
import { PostgresInventarioRepository } from './modules/inventario/infrastructure/postgres-inventario.repository';

const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret) {
  throw new Error('JWT_SECRET es obligatorio.');
}

@Module({
  imports: [
    JwtModule.register({
      secret: jwtSecret,
      signOptions: { expiresIn: '8h' },
    }),
  ],
  controllers: [
    HealthController,
    AuthController,
    CatalogController,
    CitasController,
    InventarioController,
  ],
  providers: [
    DatabaseService,
    JwtAuthGuard,
    AuthService,
    CatalogService,
    CitasService,
    PostgresInventarioRepository,
    { provide: INVENTARIO_REPOSITORY, useExisting: PostgresInventarioRepository },
    ListarInsumosUseCase,
    ReponerInsumoUseCase,
    ObtenerRecetaUseCase,
    ConfigurarRecetaUseCase,
    GestionarStockCitaUseCase,
  ],
})
export class AppModule {}
