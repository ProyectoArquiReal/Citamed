import { afterEach, describe, expect, it, vi } from 'vitest';

// El interruptor de mocks se lee al importar el módulo: cada prueba carga el servicio en el modo que necesita.
async function cargar(usandoMocks: boolean) {
  vi.resetModules();
  vi.stubEnv('VITE_USE_MOCKS', String(usandoMocks));
  const { api } = await import('./api');
  const servicio = await import('./inventarioService');
  // Los mocks simulan demora de red: aquí responden al instante.
  vi.stubGlobal('setTimeout', (tarea: () => void) => queueMicrotask(tarea));
  return { api, servicio };
}

describe('inventarioService', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('con datos de prueba acepta recetas decimales y rechaza cantidades inválidas', async () => {
    const { servicio } = await cargar(true);
    const [procedimiento] = await servicio.listarProcedimientos();
    const items = [{ insumoId: 'ins-01', cantidadRequerida: 0.3 }];

    await expect(servicio.guardarReceta(procedimiento.id, items)).resolves.toEqual(items);
    await expect(servicio.obtenerReceta(procedimiento.id)).resolves.toEqual(items);
    for (const cantidadRequerida of [0, 0.0001]) {
      await expect(
        servicio.guardarReceta(procedimiento.id, [{ insumoId: 'ins-01', cantidadRequerida }]),
      ).rejects.toThrow('hasta 3 decimales');
    }
  });

  it('con datos de prueba repone stock y valida la cantidad', async () => {
    const { servicio } = await cargar(true);
    const [insumo] = await servicio.listarInsumos();

    const repuesto = await servicio.reponerInsumo(insumo.id, { cantidad: 5, motivo: 'Compra' });
    expect(repuesto.stockFisico).toBe(insumo.stockFisico + 5);
    await expect(servicio.reponerInsumo(insumo.id, { cantidad: 0, motivo: 'x' })).rejects.toThrow('entero');
    await expect(servicio.reponerInsumo('no-existe', { cantidad: 1, motivo: 'x' })).rejects.toThrow('no encontrado');
  });

  it('con la API usa las rutas del contrato', async () => {
    const { api, servicio } = await cargar(false);
    const items = [{ insumoId: 'sellador', cantidadRequerida: 0.3 }];
    const get = vi.spyOn(api, 'get').mockImplementation(async (ruta: string) =>
      ruta === '/insumos' ? { data: { data: [] } } : { data: { items } },
    );
    const put = vi.spyOn(api, 'put').mockResolvedValue({ data: {} });
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { data: { id: 'sellador' } } });

    await expect(servicio.listarInsumos()).resolves.toEqual([]);
    await expect(servicio.obtenerReceta('srv 1')).resolves.toEqual(items);
    expect(get).toHaveBeenLastCalledWith('/servicios/srv%201/receta');
    await servicio.guardarReceta('srv-1', items);
    expect(put).toHaveBeenCalledWith('/servicios/srv-1/receta', { items });
    await servicio.reponerInsumo('sellador', { cantidad: 2, motivo: 'Compra' });
    expect(post).toHaveBeenCalledWith('/insumos/sellador/reponer', { cantidad: 2, motivo: 'Compra' });
  });
});
