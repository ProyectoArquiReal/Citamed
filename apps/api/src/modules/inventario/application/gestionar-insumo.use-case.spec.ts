import { describe, expect, it, vi } from 'vitest';
import { GestionarInsumoUseCase } from './gestionar-insumo.use-case';
import { InventarioRepository } from './inventario.repository';

describe('GestionarInsumoUseCase', () => {
  const consultorioId = '01935a00-0000-7000-8000-000000000001';

  function crearRepo(): InventarioRepository {
    return {
      listarInsumos: vi.fn(),
      crearInsumo: vi.fn().mockResolvedValue({
        id: 'ins-1',
        sku: 'OD-GUANTES',
        nombre: 'Guantes de nitrilo',
        categoria: 'BIOSEGURIDAD',
        unidadMedida: 'CAJA',
        stockFisico: 20,
        stockComprometido: 0,
        stockDisponibleReal: 20,
        stockMinimo: 5,
        alertaReposicion: false,
        esCritico: true,
      }),
      actualizarInsumo: vi.fn().mockResolvedValue({
        id: 'ins-1',
        nombre: 'Guantes de nitrilo M',
        unidadMedida: 'CAJA',
        stockFisico: 20,
        stockComprometido: 0,
        stockDisponibleReal: 20,
        stockMinimo: 8,
        alertaReposicion: false,
      }),
      eliminarInsumo: vi.fn().mockResolvedValue({ id: 'ins-1' }),
      reponerInsumo: vi.fn(),
      obtenerReceta: vi.fn(),
      configurarReceta: vi.fn(),
      reservarStockCita: vi.fn(),
      completarStockCita: vi.fn(),
      liberarStockCita: vi.fn(),
    };
  }

  it('normaliza SKU, categoría y unidad de medida al crear un producto', async () => {
    const repo = crearRepo();
    const useCase = new GestionarInsumoUseCase(repo);

    await useCase.crear(consultorioId, {
      sku: ' od-guantes ',
      nombre: ' Guantes de nitrilo ',
      categoria: ' bioseguridad ',
      unidadMedida: ' caja ',
      stockFisico: 20,
      stockMinimo: 5,
      esCritico: true,
    });

    expect(repo.crearInsumo).toHaveBeenCalledWith(consultorioId, {
      sku: 'OD-GUANTES',
      nombre: 'Guantes de nitrilo',
      categoria: 'BIOSEGURIDAD',
      unidadMedida: 'CAJA',
      stockFisico: 20,
      stockMinimo: 5,
      esCritico: true,
    });
  });

  it('rechaza valores de stock negativos', async () => {
    const useCase = new GestionarInsumoUseCase(crearRepo());
    await expect(
      useCase.crear(consultorioId, {
        sku: 'OD-X',
        nombre: 'Producto X',
        categoria: 'GENERAL',
        unidadMedida: 'UNIDAD',
        stockFisico: -1,
        stockMinimo: 2,
        esCritico: false,
      }),
    ).rejects.toThrow();
  });

  it('rechaza datos obligatorios vacíos antes de acceder al repositorio', async () => {
    const repo = crearRepo();
    const useCase = new GestionarInsumoUseCase(repo);

    await expect(
      useCase.crear(consultorioId, {
        sku: '   ',
        nombre: 'Guantes',
        categoria: 'GENERAL',
        unidadMedida: 'CAJA',
        stockFisico: 10,
        stockMinimo: 2,
        esCritico: false,
      }),
    ).rejects.toMatchObject({ status: 400, response: { code: 'INVALID_INSUMO_DATA' } });
    expect(repo.crearInsumo).not.toHaveBeenCalled();
  });

  it('normaliza los campos editables y permite eliminar un insumo', async () => {
    const repo = crearRepo();
    const useCase = new GestionarInsumoUseCase(repo);

    await useCase.actualizar(consultorioId, 'ins-1', {
      nombre: ' Guantes medianos ',
      categoria: ' bioseguridad ',
      unidadMedida: ' caja ',
      stockMinimo: 8,
      esCritico: false,
    });
    expect(repo.actualizarInsumo).toHaveBeenCalledWith(consultorioId, 'ins-1', {
      nombre: 'Guantes medianos',
      categoria: 'BIOSEGURIDAD',
      unidadMedida: 'CAJA',
      stockMinimo: 8,
      esCritico: false,
    });

    await expect(useCase.eliminar(consultorioId, 'ins-1')).resolves.toEqual({
      id: 'ins-1',
    });
    expect(repo.eliminarInsumo).toHaveBeenCalledWith(consultorioId, 'ins-1');
  });

  it('rechaza un stock mínimo negativo al actualizar', async () => {
    const repo = crearRepo();
    const useCase = new GestionarInsumoUseCase(repo);

    await expect(
      useCase.actualizar(consultorioId, 'ins-1', { stockMinimo: -1 }),
    ).rejects.toMatchObject({ status: 400, response: { code: 'INVALID_STOCK_VALUES' } });
    expect(repo.actualizarInsumo).not.toHaveBeenCalled();
  });
});
