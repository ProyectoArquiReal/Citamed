import { Module } from '@nestjs/common';
import { InventarioModule } from '../../inventario/infrastructure/inventario.module';
import { CITA_REPOSITORY } from '../domain/repositories/cita.repository';
import { CambiarEstadoCitaUseCase } from '../application/use-cases/cambiar-estado-cita.use-case';
import { ListarCitasPorFechaUseCase } from '../application/use-cases/listar-citas-por-fecha.use-case';
import { ListarCitasPorRangoUseCase } from '../application/use-cases/listar-citas-por-rango.use-case';
import { ReservarCitaUseCase } from '../application/use-cases/reservar-cita.use-case';
import { CitasController } from './http/citas.controller';
import { PostgresCitaRepository } from './postgres/postgres-cita.repository';
import { CITA_ADJUNTO_REPOSITORY } from '../application/ports/cita-adjunto.repository';
import { ALMACEN_ADJUNTOS } from '../application/ports/almacen-adjuntos';
import { GuardarAdjuntoCitaUseCase } from '../application/use-cases/guardar-adjunto-cita.use-case';
import { PostgresCitaAdjuntoRepository } from './postgres/postgres-cita-adjunto.repository';
import { MinioAdjuntoAdapter } from '../../../shared/infrastructure/storage/minio-adjunto.adapter';

@Module({
  imports: [InventarioModule],
  controllers: [CitasController],
  providers: [
    { provide: CITA_REPOSITORY, useClass: PostgresCitaRepository },
    { provide: CITA_ADJUNTO_REPOSITORY, useClass: PostgresCitaAdjuntoRepository },
    { provide: ALMACEN_ADJUNTOS, useClass: MinioAdjuntoAdapter },
    {
      provide: GuardarAdjuntoCitaUseCase,
      inject: [CITA_ADJUNTO_REPOSITORY, ALMACEN_ADJUNTOS],
      useFactory: (repositorio, almacen) =>
        new GuardarAdjuntoCitaUseCase(repositorio, almacen),
    },
    {
      provide: ListarCitasPorFechaUseCase,
      inject: [CITA_REPOSITORY],
      useFactory: (repository) => new ListarCitasPorFechaUseCase(repository),
    },
    {
      provide: ListarCitasPorRangoUseCase,
      inject: [CITA_REPOSITORY],
      useFactory: (repository) => new ListarCitasPorRangoUseCase(repository),
    },
    {
      provide: ReservarCitaUseCase,
      inject: [CITA_REPOSITORY],
      useFactory: (repository) => new ReservarCitaUseCase(repository),
    },
    {
      provide: CambiarEstadoCitaUseCase,
      inject: [CITA_REPOSITORY],
      useFactory: (repository) => new CambiarEstadoCitaUseCase(repository),
    },
  ],
})
export class AgendamientoModule {}
