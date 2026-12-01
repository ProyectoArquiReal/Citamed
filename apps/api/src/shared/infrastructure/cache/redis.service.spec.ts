import { afterEach, describe, expect, it, vi } from 'vitest';

const { cliente } = vi.hoisted(() => ({
  cliente: {
    on: vi.fn(),
    connect: vi.fn().mockResolvedValue(undefined),
    get: vi.fn(),
    set: vi.fn(),
    eval: vi.fn(),
    del: vi.fn(),
    close: vi.fn().mockResolvedValue(undefined),
    isReady: true,
    isOpen: true,
  },
}));
vi.mock('redis', () => ({ createClient: vi.fn(() => cliente) }));

import { RedisService } from './redis.service';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
  cliente.get.mockReset();
  cliente.set.mockReset();
  cliente.eval.mockReset();
  cliente.del.mockReset();
  cliente.close.mockClear();
  cliente.isReady = true;
});

describe('RedisService', () => {
  it('usa Redis para leer, guardar, contar atómicamente y limpiar', async () => {
    vi.stubEnv('REDIS_URL', 'redis://localhost:6379');
    cliente.get.mockResolvedValue(JSON.stringify([{ id: 's1' }]));
    cliente.eval.mockResolvedValue(3);
    const redis = new RedisService();

    await expect(redis.obtener('catalogo:t1:servicios')).resolves.toEqual([{ id: 's1' }]);
    await redis.guardar('catalogo:t1:servicios', [{ id: 's1' }], 60);
    await expect(redis.incrementarVentana('auth:login:a', 900)).resolves.toBe(3);
    await redis.eliminar('auth:login:a');
    await redis.onModuleDestroy();

    expect(cliente.set).toHaveBeenCalledWith(
      'catalogo:t1:servicios',
      JSON.stringify([{ id: 's1' }]),
      { EX: 60 },
    );
    expect(cliente.eval).toHaveBeenCalledWith(expect.stringContaining('INCR'), {
      keys: ['auth:login:a'],
      arguments: ['900'],
    });
    expect(cliente.close).toHaveBeenCalledOnce();
  });

  it('usa ventanas locales si Redis falta o falla y respeta la expiración', async () => {
    vi.useFakeTimers();
    const redisLocal = new RedisService();
    await expect(redisLocal.incrementarVentana('x', 1)).resolves.toBe(1);
    await expect(redisLocal.incrementarVentana('x', 1)).resolves.toBe(2);
    await redisLocal.eliminar('x');
    await expect(redisLocal.incrementarVentana('x', 1)).resolves.toBe(1);
    await vi.advanceTimersByTimeAsync(1_001);
    await expect(redisLocal.incrementarVentana('x', 1)).resolves.toBe(1);

    vi.stubEnv('REDIS_URL', 'redis://localhost:6379');
    cliente.eval.mockRejectedValue(new Error('offline'));
    const redisFallback = new RedisService();
    await expect(redisFallback.incrementarVentana('failed', 30)).resolves.toBe(1);
    expect(cliente.eval).toHaveBeenCalledOnce();
  });

  it('tolera fallos de lectura y escritura sin propagar el error', async () => {
    vi.stubEnv('REDIS_URL', 'redis://localhost:6379');
    cliente.get.mockRejectedValue(new Error('offline'));
    cliente.set.mockRejectedValue(new Error('offline'));
    const redis = new RedisService();
    await expect(redis.obtener('x')).resolves.toBeUndefined();
    await expect(redis.guardar('x', {}, 1)).resolves.toBeUndefined();
  });
});
