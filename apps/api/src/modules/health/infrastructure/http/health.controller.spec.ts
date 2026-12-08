import { ServiceUnavailableException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('devuelve estado y timestamp cuando la API está disponible', async () => {
    const verificarEstado = {
      execute: vi.fn().mockResolvedValue('2026-12-03T14:00:00.000Z'),
    };
    const controller = new HealthController(verificarEstado as never);

    await expect(controller.check()).resolves.toEqual({
      status: 'ok',
      service: 'citamed-api',
      version: '0.3.2',
      database: 'connected',
      timestamp: '2026-12-03T14:00:00.000Z',
    });
    expect(verificarEstado.execute).toHaveBeenCalledOnce();
  });

  it('responde 503 con la base de datos desconectada si falla la verificación', async () => {
    const verificarEstado = {
      execute: vi.fn().mockRejectedValue(new Error('conexión rechazada')),
    };
    const controller = new HealthController(verificarEstado as never);

    await expect(controller.check()).rejects.toMatchObject({
      status: 503,
      response: { status: 'error', database: 'disconnected' },
    });
    await expect(controller.check()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
