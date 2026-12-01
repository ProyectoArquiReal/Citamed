import { Module } from '@nestjs/common';
import { InventarioModule } from '../../inventario/infrastructure/inventario.module';
import { CITA_REPOSITORY } from '../domain/repositories/cita.repository';
import { CambiarEstadoCitaUseCase } from '../application/use-cases/cambiar-estado-cita.use-case';
import { ListarCitasPorFechaUseCase } from '../application/use-cases/listar-citas-por-fecha.use-case';
import { ReservarCitaUseCase } from '../application/use-cases/reservar-cita.use-case';
import { CitasController } from './http/citas.controller';
import { PostgresCitaRepository } from './postgres/postgres-cita.repository';

@Module({
  imports: [InventarioModule],
  controllers: [CitasController],
  providers: [
    { provide: CITA_REPOSITORY, useClass: PostgresCitaRepository },
    {
      provide: ListarCitasPorFechaUseCase,
      inject: [CITA_REPOSITORY],
      useFactory: (repository) => new ListarCitasPorFechaUseCase(repository),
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
