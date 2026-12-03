import { Module } from '@nestjs/common';
import { USUARIO_REPOSITORY } from '../domain/repositories/usuario.repository';
import { IniciarSesionUseCase } from '../application/use-cases/iniciar-sesion.use-case';
import { RegistrarUsuarioUseCase } from '../application/use-cases/registrar-usuario.use-case';
import { VERIFICADOR_CONTRASENA } from '../application/ports/verificador-contrasena';
import { EMISOR_TOKEN } from '../application/ports/emisor-token';
import { AccesoController } from './http/acceso.controller';
import { PostgresUsuarioRepository } from './postgres/postgres-usuario.repository';
import { Argon2VerificadorContrasena } from './security/argon2-verificador-contrasena';
import { JwtEmisorToken } from './security/jwt-emisor-token';
import { INTENTOS_INICIO_SESION } from '../application/ports/intentos-inicio-sesion';
import { RedisIntentosInicioSesionAdapter } from './security/redis-intentos-inicio-sesion.adapter';
import { RedisModule } from '../../../shared/infrastructure/cache/redis.module';

@Module({
  imports: [RedisModule],
  controllers: [AccesoController],
  providers: [
    { provide: USUARIO_REPOSITORY, useClass: PostgresUsuarioRepository },
    { provide: VERIFICADOR_CONTRASENA, useClass: Argon2VerificadorContrasena },
    { provide: EMISOR_TOKEN, useClass: JwtEmisorToken },
    { provide: INTENTOS_INICIO_SESION, useClass: RedisIntentosInicioSesionAdapter },
    {
      provide: IniciarSesionUseCase,
      inject: [USUARIO_REPOSITORY, VERIFICADOR_CONTRASENA, EMISOR_TOKEN, INTENTOS_INICIO_SESION],
      useFactory: (repository, verificadorContrasena, emisorToken, intentos) =>
        new IniciarSesionUseCase(
          repository,
          verificadorContrasena,
          emisorToken,
          intentos,
          Number(process.env.AUTH_LOGIN_RATE_LIMIT_MAX) || 5,
          Number(process.env.AUTH_LOGIN_RATE_LIMIT_WINDOW_SECONDS) || 900,
        ),
    },
    {
      provide: RegistrarUsuarioUseCase,
      inject: [USUARIO_REPOSITORY, VERIFICADOR_CONTRASENA, EMISOR_TOKEN],
      useFactory: (repository, verificadorContrasena, emisorToken) =>
        new RegistrarUsuarioUseCase(repository, verificadorContrasena, emisorToken),
    },
  ],
})
export class AccesoModule {}
