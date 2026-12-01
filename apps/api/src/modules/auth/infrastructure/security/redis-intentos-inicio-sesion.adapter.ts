import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { IntentosInicioSesion } from '../../application/ports/intentos-inicio-sesion';
import { RedisService } from '../../../../shared/infrastructure/cache/redis.service';

@Injectable()
export class RedisIntentosInicioSesionAdapter implements IntentosInicioSesion {
  constructor(private readonly redis: RedisService) {}

  incrementar(correoElectronico: string, ventanaSegundos: number): Promise<number> {
    return this.redis.incrementarVentana(this.clave(correoElectronico), ventanaSegundos);
  }

  limpiar(correoElectronico: string): Promise<void> {
    return this.redis.eliminar(this.clave(correoElectronico));
  }

  private clave(correoElectronico: string): string {
    const digest = createHash('sha256')
      .update(correoElectronico.trim().toLowerCase())
      .digest('hex');
    return `auth:login:${digest}`;
  }
}
