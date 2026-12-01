import { Module } from '@nestjs/common';
import { ListarServiciosUseCase } from '../application/use-cases/listar-servicios.use-case';
import { ListarEspecialistasUseCase } from '../application/use-cases/listar-especialistas.use-case';
import { CATALOGO_REPOSITORY } from '../domain/repositories/catalogo.repository';
import { CatalogoController } from './http/catalogo.controller';
import { PostgresCatalogoRepository } from './postgres/postgres-catalogo.repository';
import { RedisModule } from '../../../shared/infrastructure/cache/redis.module';
import { CACHE_DISTRIBUIDA } from '../../../shared/application/ports/cache-distribuida';

@Module({
  imports: [RedisModule],
  controllers: [CatalogoController],
  providers: [
    { provide: CATALOGO_REPOSITORY, useClass: PostgresCatalogoRepository },
    {
      provide: ListarServiciosUseCase,
      inject: [CATALOGO_REPOSITORY, CACHE_DISTRIBUIDA],
      useFactory: (repository, cache) => new ListarServiciosUseCase(repository, cache),
    },
    {
      provide: ListarEspecialistasUseCase,
      inject: [CATALOGO_REPOSITORY, CACHE_DISTRIBUIDA],
      useFactory: (repository, cache) => new ListarEspecialistasUseCase(repository, cache),
    },
  ],
})
export class CatalogoModule {}
