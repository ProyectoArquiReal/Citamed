import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { AuthUserPayload } from '../../../../shared/auth/auth.types';
import { InventarioController } from './inventario.controller';

function crearControlador() {
  const casos = {
    listarInsumos: { execute: vi.fn().mockResolvedValue([{ id: 'insumo-1' }]) },
    reponerInsumo: { execute: vi.fn().mockResolvedValue({ id: 'insumo-1' }) },
    obtenerReceta: { execute: vi.fn().mockResolvedValue([{ insumoId: 'insumo-1' }]) },
    configurarReceta: { execute: vi.fn().mockResolvedValue([{ insumoId: 'insumo-1' }]) },
  };
  const controller = new InventarioController(
    casos.listarInsumos as never,
    casos.reponerInsumo as never,
    casos.obtenerReceta as never,
    casos.configurarReceta as never,
  );
  return { controller, casos };
}

const bodega: AuthUserPayload = {
  sub: 'usuario-1',
  consultorioId: 'consultorio-1',
  email: 'bodega@example.test',
  rol: 'ADMIN_BODEGA',
};

describe('InventarioController', () => {
  it('devuelve el contrato de inventario y receta', async () => {
    const { controller, casos } = crearControlador();

    await expect(controller.getInsumos(bodega)).resolves.toEqual({
      data: [{ id: 'insumo-1' }],
    });
    await expect(controller.getReceta(bodega, 'servicio-1')).resolves.toEqual({
      items: [{ insumoId: 'insumo-1' }],
    });
    expect(casos.listarInsumos.execute).toHaveBeenCalledWith('consultorio-1');
    expect(casos.obtenerReceta.execute).toHaveBeenCalledWith(
      'consultorio-1',
      'servicio-1',
    );
  });

  it('restringe reposición y edición de receta a ADMIN_BODEGA', async () => {
    const { controller, casos } = crearControlador();
    const dtoReposicion = { cantidad: 2, motivo: 'Compra' };
    const dtoReceta = { items: [{ insumoId: 'insumo-1', cantidadRequerida: 1 }] };

    await expect(
      controller.postReposicion(bodega, 'insumo-1', dtoReposicion),
    ).resolves.toEqual({ data: { id: 'insumo-1' } });
    await expect(
      controller.putReceta(bodega, 'servicio-1', dtoReceta),
    ).resolves.toEqual({ items: [{ insumoId: 'insumo-1' }] });
    expect(casos.reponerInsumo.execute).toHaveBeenCalledWith(
      'consultorio-1',
      'insumo-1',
      2,
      'Compra',
    );
    expect(casos.configurarReceta.execute).toHaveBeenCalledWith(
      'consultorio-1',
      'servicio-1',
      dtoReceta.items,
    );

    const recepcion = { ...bodega, rol: 'RECEPCIONISTA' };
    await expect(
      controller.postReposicion(recepcion, 'insumo-1', dtoReposicion),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      controller.putReceta(recepcion, 'servicio-1', dtoReceta),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
