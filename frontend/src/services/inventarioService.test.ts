import { afterEach, describe, expect, it, vi } from 'vitest';

// El interruptor de mocks se lee al importar el módulo: cada prueba carga el servicio en el modo que necesita.
async function cargar(usandoMocks: boolean) {
  vi.resetModules();
  vi.stubEnv('VITE_USE_MOCKS', String(usandoMocks));
  // Acelera las demoras simuladas incluso al importar el servicio por primera vez.
  vi.stubGlobal('setTimeout', (tarea: () => void) => queueMicrotask(tarea));
  const { api } = await import('./api');
  const servicio = await import('./inventarioService');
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
    await expect(servicio.guardarReceta(procedimiento.id, [])).rejects.toThrow(
      'al menos un insumo',
    );
    for (const cantidadRequerida of [0, 0.0001]) {
      await expect(
        servicio.guardarReceta(procedimiento.id, [{ insumoId: 'ins-01', cantidadRequerida }]),
      ).rejects.toThrow('hasta 3 decimales');
    }

    const recetas = await servicio.listarRecetas();
    expect(recetas.length).toBeGreaterThan(0);
    expect(recetas[0]).toMatchObject({
      servicioId: procedimiento.id,
      servicioNombre: procedimiento.nombre,
      items,
    });
    await expect(servicio.eliminarReceta(procedimiento.id)).resolves.toBeUndefined();
    await expect(servicio.obtenerReceta(procedimiento.id)).resolves.toEqual([]);
    await expect(servicio.eliminarReceta(procedimiento.id)).rejects.toThrow('no tiene una receta');
  }, 15_000);

  it('con datos de prueba repone stock y valida la cantidad', async () => {
    const { servicio } = await cargar(true);
    const [insumo] = await servicio.listarInsumos();

    const repuesto = await servicio.reponerInsumo(insumo.id, { cantidad: 5, motivo: 'Compra' });
    expect(repuesto.stockFisico).toBe(insumo.stockFisico + 5);
    await expect(servicio.reponerInsumo(insumo.id, { cantidad: 0, motivo: 'x' })).rejects.toThrow('entero');
    await expect(servicio.reponerInsumo('no-existe', { cantidad: 1, motivo: 'x' })).rejects.toThrow('no encontrado');
  }, 15_000);

  it('con datos de prueba crea, edita y elimina productos con saldos recalculados', async () => {
    const { servicio } = await cargar(true);
    const creado = await servicio.crearInsumo({
      sku: ' sku-test ',
      nombre: ' Gasa estéril ',
      unidadMedida: ' paquete ',
      stockFisico: 2,
      stockMinimo: 5,
    });

    expect(creado).toMatchObject({
      id: expect.any(String),
      sku: 'SKU-TEST',
      nombre: 'Gasa estéril',
      categoria: 'GENERAL',
      unidadMedida: 'PAQUETE',
      stockDisponibleReal: 2,
      alertaReposicion: true,
      esCritico: true,
    });

    await expect(
      servicio.actualizarInsumo(creado.id, { nombre: 'Gasa limpia', stockMinimo: 1 }),
    ).resolves.toMatchObject({ nombre: 'Gasa limpia', stockMinimo: 1, alertaReposicion: false });
    await expect(servicio.actualizarInsumo('no-existe', { nombre: 'x' })).rejects.toThrow(
      'no encontrado',
    );
    await expect(servicio.eliminarInsumo(creado.id)).resolves.toEqual({ id: creado.id });
    await expect(servicio.eliminarInsumo(creado.id)).rejects.toThrow('no encontrado');
    await expect(servicio.eliminarInsumo('ins-01')).rejects.toThrow('stock comprometido');
    await expect(servicio.obtenerReceta('sin-receta')).resolves.toEqual([]);

    // Regla A1: no permite eliminar un producto sin stock comprometido si participa en una receta.
    const vinculado = await servicio.crearInsumo({
      sku: 'VINC-01',
      nombre: 'Insumo en receta',
      unidadMedida: 'UNIDAD',
      stockFisico: 5,
      stockMinimo: 1,
    });
    const [procedimiento] = await servicio.listarProcedimientos();
    await servicio.guardarReceta(procedimiento.id, [
      { insumoId: vinculado.id, cantidadRequerida: 1 },
    ]);
    await expect(servicio.eliminarInsumo(vinculado.id)).rejects.toThrow('forma parte de la receta');
    const listado = await servicio.listarInsumos();
    expect(listado.find((i) => i.id === vinculado.id)?.recetasVinculadas).toEqual([
      { servicioId: procedimiento.id, servicioNombre: procedimiento.nombre },
    ]);
  }, 15_000);

  it('con la API usa las rutas del contrato', async () => {
    const { api, servicio } = await cargar(false);
    const items = [{ insumoId: 'sellador', cantidadRequerida: 0.3 }];
    const servicios = [
      {
        id: 'valoracion',
        codigo: 'VAL-01',
        nombre: 'Valoración',
        descripcion: '',
        duracionMinutos: 30,
        tipo: 'VALORACION',
        precioBase: 25,
        requiereInsumos: false,
      },
      {
        id: 'procedimiento',
        codigo: 'PROC-01',
        nombre: 'Profilaxis',
        descripcion: '',
        duracionMinutos: 45,
        tipo: 'PROCEDIMIENTO',
        precioBase: 35,
        requiereInsumos: true,
      },
    ];
    const insumo = {
      id: 'sellador',
      sku: 'SELL-01',
      nombre: 'Sellador',
      categoria: 'GENERAL',
      unidadMedida: 'UNIDAD',
      stockFisico: 2,
      stockComprometido: 0,
      stockDisponibleReal: 2,
      stockMinimo: 1,
      alertaReposicion: false,
    };
    const get = vi.spyOn(api, 'get').mockImplementation(async (ruta: string) => {
      if (ruta === '/insumos') return { data: { data: [insumo] } } as never;
      if (ruta === '/servicios') return { data: { data: servicios } } as never;
      if (ruta === '/recetas') return { data: { data: [] } } as never;
      return { data: { items } } as never;
    });
    const put = vi.spyOn(api, 'put').mockResolvedValue({ data: {} });
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { data: insumo } });
    const patch = vi.spyOn(api, 'patch').mockResolvedValue({ data: { data: insumo } });
    const remove = vi.spyOn(api, 'delete').mockResolvedValue({ data: { data: { id: 'sellador' } } });

    await expect(servicio.listarInsumos()).resolves.toEqual([insumo]);
    await expect(servicio.listarProcedimientos()).resolves.toEqual([servicios[1]]);
    await expect(servicio.listarRecetas()).resolves.toEqual([]);
    expect(get).toHaveBeenCalledWith('/recetas');
    await expect(servicio.obtenerReceta('srv 1')).resolves.toEqual(items);
    expect(get).toHaveBeenLastCalledWith('/servicios/srv%201/receta');
    await servicio.guardarReceta('srv-1', items);
    expect(put).toHaveBeenCalledWith('/servicios/srv-1/receta', { items });
    await servicio.eliminarReceta('srv-1');
    expect(remove).toHaveBeenCalledWith('/servicios/srv-1/receta');
    await servicio.reponerInsumo('sellador', { cantidad: 2, motivo: 'Compra' });
    expect(post).toHaveBeenCalledWith('/insumos/sellador/reponer', { cantidad: 2, motivo: 'Compra' });
    await servicio.crearInsumo({
      sku: 'SELL-01', nombre: 'Sellador', unidadMedida: 'UNIDAD', stockFisico: 2, stockMinimo: 1,
    });
    expect(post).toHaveBeenCalledWith('/insumos', expect.objectContaining({ sku: 'SELL-01' }));
    await servicio.actualizarInsumo('sellador', { nombre: 'Sellador nuevo' });
    expect(patch).toHaveBeenCalledWith('/insumos/sellador', { nombre: 'Sellador nuevo' });
    await servicio.eliminarInsumo('sellador');
    expect(remove).toHaveBeenCalledWith('/insumos/sellador');
  }, 15_000);
});
