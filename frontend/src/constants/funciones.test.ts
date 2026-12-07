import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('funciones por versión', () => {
  it('habilita inventario por defecto y lo deshabilita solo con opt-out explícito', async () => {
    vi.resetModules();
    vi.stubEnv('VITE_INVENTARIO', '');
    const predeterminado = await import('./funciones');
    expect(predeterminado.INVENTARIO_HABILITADO).toBe(true);

    vi.resetModules();
    vi.stubEnv('VITE_INVENTARIO', 'false');
    const deshabilitado = await import('./funciones');
    expect(deshabilitado.INVENTARIO_HABILITADO).toBe(false);
  });
});
