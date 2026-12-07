import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { DatabaseModule } from './shared/database/database.module';
import { SharedAuthModule } from './shared/auth/auth.module';
import { ApiExceptionFilter } from './shared/infrastructure/http/api-exception.filter';
import { AccesoModule } from './modules/auth/infrastructure/acceso.module';
import { CatalogoModule } from './modules/catalogo/infrastructure/catalogo.module';
import { AgendamientoModule } from './modules/citas/infrastructure/agendamiento.module';
import { HealthModule } from './modules/health/infrastructure/health.module';
import { InventarioModule } from './modules/inventario/infrastructure/inventario.module';
import { BusquedaModule } from './modules/busqueda/infrastructure/busqueda.module';
import { AdministracionModule } from './modules/administracion/infrastructure/administracion.module';

const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret) {
  throw new Error('JWT_SECRET es obligatorio.');
}

@Module({
  imports: [
    DatabaseModule,
    SharedAuthModule,
    JwtModule.register({
      global: true,
      secret: jwtSecret,
      signOptions: { expiresIn: '8h' },
    }),
    AccesoModule,
    CatalogoModule,
    AgendamientoModule,
    InventarioModule,
    BusquedaModule,
    AdministracionModule,
    HealthModule,
  ],
  providers: [{ provide: APP_FILTER, useClass: ApiExceptionFilter }],
})
export class AppModule {}
