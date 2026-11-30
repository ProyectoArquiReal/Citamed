import { Module } from '@nestjs/common';
import { ListarServiciosUseCase } from '../application/use-cases/listar-servicios.use-case';
import { ListarEspecialistasUseCase } from '../application/use-cases/listar-especialistas.use-case';
import { CATALOGO_REPOSITORY } from '../domain/repositories/catalogo.repository';
import { CatalogoController } from './http/catalogo.controller';
import { PostgresCatalogoRepository } from './postgres/postgres-catalogo.repository';

@Module({
  controllers: [CatalogoController],
  providers: [
    { provide: CATALOGO_REPOSITORY, useClass: PostgresCatalogoRepository },
    {
      provide: ListarServiciosUseCase,
      inject: [CATALOGO_REPOSITORY],
      useFactory: (repository) => new ListarServiciosUseCase(repository),
    },
    {
      provide: ListarEspecialistasUseCase,
      inject: [CATALOGO_REPOSITORY],
      useFactory: (repository) => new ListarEspecialistasUseCase(repository),
    },
  ],
})
export class CatalogoModule {}
