import { Module } from '@nestjs/common';
import { RedisModule } from '../../../shared/infrastructure/cache/redis.module';
import { AdministracionService } from '../application/administracion.service';
import { ADMINISTRACION_REPOSITORY } from '../domain/administracion.types';
import { AdministracionController } from './http/administracion.controller';
import { PostgresAdministracionRepository } from './postgres/postgres-administracion.repository';

@Module({
  imports: [RedisModule],
  controllers: [AdministracionController],
  providers: [
    PostgresAdministracionRepository,
    {
      provide: ADMINISTRACION_REPOSITORY,
      useExisting: PostgresAdministracionRepository,
    },
    AdministracionService,
  ],
})
export class AdministracionModule {}
