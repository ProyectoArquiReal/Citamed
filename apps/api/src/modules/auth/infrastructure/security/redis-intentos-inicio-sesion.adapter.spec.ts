import { describe, expect, it, vi } from 'vitest';
import { RedisIntentosInicioSesionAdapter } from './redis-intentos-inicio-sesion.adapter';

describe('RedisIntentosInicioSesionAdapter', () => {
  it('usa un hash del correo normalizado y delega el límite atómico', async () => {
    const redis = { incrementarVentana: vi.fn().mockResolvedValue(4), eliminar: vi.fn() };
    const adapter = new RedisIntentosInicioSesionAdapter(redis as never);
    await expect(adapter.incrementar(' User@Example.Test ', 60)).resolves.toBe(4);
    const clave = redis.incrementarVentana.mock.calls[0][0] as string;
    expect(clave).toMatch(/^auth:login:[a-f0-9]{64}$/);
    expect(clave).not.toContain('User');
    await adapter.limpiar('user@example.test');
    expect(redis.eliminar).toHaveBeenCalledWith(clave);
  });
});
