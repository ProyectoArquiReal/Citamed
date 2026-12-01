import { Module } from '@nestjs/common';
import { ConfigurarRecetaUseCase } from '../application/configurar-receta.use-case';
import { GestionarInsumoUseCase } from '../application/gestionar-insumo.use-case';
import { GestionarStockCitaUseCase } from '../application/gestionar-stock-cita.use-case';
import { INVENTARIO_REPOSITORY } from '../application/inventario.tokens';
import { ListarInsumosUseCase } from '../application/listar-insumos.use-case';
import { ObtenerRecetaUseCase } from '../application/obtener-receta.use-case';
import { ReponerInsumoUseCase } from '../application/reponer-insumo.use-case';
import { InventarioController } from './http/inventario.controller';
import { PostgresInventarioRepository } from './postgres-inventario.repository';

@Module({
  controllers: [InventarioController],
  providers: [
    PostgresInventarioRepository,
    { provide: INVENTARIO_REPOSITORY, useExisting: PostgresInventarioRepository },
    ListarInsumosUseCase,
    ReponerInsumoUseCase,
    GestionarInsumoUseCase,
    ObtenerRecetaUseCase,
    ConfigurarRecetaUseCase,
    GestionarStockCitaUseCase,
  ],
  exports: [GestionarStockCitaUseCase],
})
export class InventarioModule {}
