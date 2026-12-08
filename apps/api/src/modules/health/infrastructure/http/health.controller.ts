import {
  Controller,
  Get,
  ServiceUnavailableException,
} from '@nestjs/common';
import { VerificarEstadoApiUseCase } from '../../application/use-cases/verificar-estado-api.use-case';

@Controller('health')
export class HealthController {
  constructor(private readonly verificarEstado: VerificarEstadoApiUseCase) {}

  @Get()
  async check() {
    try {
      const timestamp = await this.verificarEstado.execute();
      return {
        status: 'ok',
        service: 'citamed-api',
        version: '0.3.2',
        database: 'connected',
        timestamp,
      };
    } catch {
      throw new ServiceUnavailableException({
        status: 'error',
        database: 'disconnected',
      });
    }
  }
}
