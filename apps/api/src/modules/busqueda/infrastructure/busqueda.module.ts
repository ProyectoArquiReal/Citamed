import { Module } from '@nestjs/common';
import { BUSQUEDA_CITAS_REPOSITORY } from '../domain/repositories/busqueda-citas.repository';
import { BuscarCitasUseCase } from '../application/use-cases/buscar-citas.use-case';
import { BusquedaController } from './http/busqueda.controller';
import { PostgresBusquedaCitasRepository } from './postgres/postgres-busqueda-citas.repository';

@Module({
  controllers: [BusquedaController],
  providers: [
    { provide: BUSQUEDA_CITAS_REPOSITORY, useClass: PostgresBusquedaCitasRepository },
    {
      provide: BuscarCitasUseCase,
      inject: [BUSQUEDA_CITAS_REPOSITORY],
      useFactory: (repository) => new BuscarCitasUseCase(repository),
    },
  ],
})
export class BusquedaModule {}
