import { describe, expect, it, vi } from 'vitest';
import { ConfigurarRecetaUseCase } from './configurar-receta.use-case';
import { GestionarStockCitaUseCase } from './gestionar-stock-cita.use-case';
import { ListarInsumosUseCase } from './listar-insumos.use-case';
import { ObtenerRecetaUseCase } from './obtener-receta.use-case';
import { ReponerInsumoUseCase } from './reponer-insumo.use-case';

function repositorioFalso() {
  return {
    listarInsumos: vi.fn().mockResolvedValue([{ id: 'insumo-1' }]),
    reponerInsumo: vi.fn().mockResolvedValue({ id: 'insumo-1' }),
    obtenerReceta: vi.fn().mockResolvedValue([{ insumoId: 'insumo-1', cantidadRequerida: 1 }]),
    listarRecetas: vi.fn().mockResolvedValue([]),
    configurarReceta: vi.fn().mockResolvedValue([]),
    eliminarReceta: vi.fn().mockResolvedValue({ servicioId: 'servicio-1' }),
    reservarStockCita: vi.fn().mockResolvedValue(undefined),
    completarStockCita: vi.fn().mockResolvedValue(undefined),
    liberarStockCita: vi.fn().mockResolvedValue(undefined),
  };
}

describe('Casos de uso del contexto inventario', () => {
  it('delega consulta, reposición y configuración de receta al repositorio', async () => {
    const repositorio = repositorioFalso();
    const items = [{ insumoId: 'insumo-1', cantidadRequerida: 2 }];

    await expect(new ListarInsumosUseCase(repositorio).execute('consultorio-1')).resolves.toEqual([
      { id: 'insumo-1' },
    ]);
    await new ReponerInsumoUseCase(repositorio).execute(
      'consultorio-1',
      'insumo-1',
      3,
      'Compra',
    );
    await expect(
      new ObtenerRecetaUseCase(repositorio).execute('consultorio-1', 'servicio-1'),
    ).resolves.toHaveLength(1);
    const configurar = new ConfigurarRecetaUseCase(repositorio);
    await configurar.execute('consultorio-1', 'servicio-1', items);
    await configurar.listarRecetas('consultorio-1');
    await configurar.eliminarReceta('consultorio-1', 'servicio-1');

    expect(repositorio.listarRecetas).toHaveBeenCalledWith('consultorio-1');
    expect(repositorio.eliminarReceta).toHaveBeenCalledWith(
      'consultorio-1',
      'servicio-1',
    );

    expect(repositorio.reponerInsumo).toHaveBeenCalledWith(
      'consultorio-1',
      'insumo-1',
      3,
      'Compra',
    );
    expect(repositorio.configurarReceta).toHaveBeenCalledWith(
      'consultorio-1',
      'servicio-1',
      items,
    );
  });

  it('mantiene las operaciones de cita dentro del cliente transaccional recibido', async () => {
    const repositorio = repositorioFalso();
    const casoDeUso = new GestionarStockCitaUseCase(repositorio);
    const transaccion = { query: vi.fn() };

    await casoDeUso.reservar(transaccion, 'consultorio-1', 'cita-1', 'servicio-1');
    await casoDeUso.completar(transaccion, 'consultorio-1', 'cita-1');
    await casoDeUso.liberar(transaccion, 'consultorio-1', 'cita-1');

    expect(repositorio.reservarStockCita).toHaveBeenCalledWith(
      transaccion,
      'consultorio-1',
      'cita-1',
      'servicio-1',
    );
    expect(repositorio.completarStockCita).toHaveBeenCalledWith(
      transaccion,
      'consultorio-1',
      'cita-1',
    );
    expect(repositorio.liberarStockCita).toHaveBeenCalledWith(
      transaccion,
      'consultorio-1',
      'cita-1',
    );
  });
});
