import { Module } from '@nestjs/common';
import { VerificarEstadoApiUseCase } from '../application/use-cases/verificar-estado-api.use-case';
import { ESTADO_API_REPOSITORY } from '../domain/repositories/estado-api.repository';
import { HealthController } from './http/health.controller';
import { PostgresEstadoApiRepository } from './postgres/postgres-health.repository';

@Module({
  controllers: [HealthController],
  providers: [
    { provide: ESTADO_API_REPOSITORY, useClass: PostgresEstadoApiRepository },
    {
      provide: VerificarEstadoApiUseCase,
      inject: [ESTADO_API_REPOSITORY],
      useFactory: (repository) => new VerificarEstadoApiUseCase(repository),
    },
  ],
})
export class HealthModule {}
