import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { AuthUserPayload } from '../../../../shared/auth/auth.types';
import { InventarioController } from './inventario.controller';

function crearControlador() {
  const casos = {
    listarInsumos: { execute: vi.fn().mockResolvedValue([{ id: 'insumo-1' }]) },
    reponerInsumo: { execute: vi.fn().mockResolvedValue({ id: 'insumo-1' }) },
    obtenerReceta: { execute: vi.fn().mockResolvedValue([{ insumoId: 'insumo-1' }]) },
    configurarReceta: {
      execute: vi.fn().mockResolvedValue([{ insumoId: 'insumo-1' }]),
      listarRecetas: vi.fn().mockResolvedValue([{ servicioId: 'servicio-1' }]),
      eliminarReceta: vi.fn().mockResolvedValue({ servicioId: 'servicio-1' }),
    },
    gestionarInsumo: {
      crear: vi.fn().mockResolvedValue({ id: 'insumo-1' }),
      actualizar: vi.fn().mockResolvedValue({ id: 'insumo-1' }),
      eliminar: vi.fn().mockResolvedValue({ id: 'insumo-1' }),
    },
  };
  const controller = new InventarioController(
    casos.listarInsumos as never,
    casos.reponerInsumo as never,
    casos.obtenerReceta as never,
    casos.configurarReceta as never,
    casos.gestionarInsumo as never,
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
    await expect(controller.getRecetas(bodega)).resolves.toEqual({
      data: [{ servicioId: 'servicio-1' }],
    });
    await expect(controller.getReceta(bodega, 'servicio-1')).resolves.toEqual({
      items: [{ insumoId: 'insumo-1' }],
    });
    expect(casos.listarInsumos.execute).toHaveBeenCalledWith('consultorio-1');
    expect(casos.configurarReceta.listarRecetas).toHaveBeenCalledWith('consultorio-1');
    expect(casos.obtenerReceta.execute).toHaveBeenCalledWith(
      'consultorio-1',
      'servicio-1',
    );
  });

  it('permite a recepción consultar insumos y recetas en modo lectura', async () => {
    const { controller, casos } = crearControlador();
    const recepcion: AuthUserPayload = {
      ...bodega,
      rol: 'RECEPCIONISTA',
    };

    await expect(controller.getInsumos(recepcion)).resolves.toEqual({
      data: [{ id: 'insumo-1' }],
    });
    await expect(controller.getRecetas(recepcion)).resolves.toEqual({
      data: [{ servicioId: 'servicio-1' }],
    });
    await expect(controller.getReceta(recepcion, 'servicio-1')).resolves.toEqual({
      items: [{ insumoId: 'insumo-1' }],
    });
    expect(casos.listarInsumos.execute).toHaveBeenCalledWith('consultorio-1');
    expect(casos.configurarReceta.listarRecetas).toHaveBeenCalledWith('consultorio-1');
    expect(casos.obtenerReceta.execute).toHaveBeenCalledWith(
      'consultorio-1',
      'servicio-1',
    );
  });

  it('restringe la lectura de insumos y recetas a usuarios con permiso inventario:ver', async () => {
    const { controller, casos } = crearControlador();
    const sinPermiso: AuthUserPayload = {
      ...bodega,
      rol: 'ESPECIALISTA',
      permisos: ['agenda:ver'],
    };

    await expect(controller.getInsumos(sinPermiso)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(controller.getRecetas(sinPermiso)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(
      controller.getReceta(sinPermiso, 'servicio-1'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(casos.listarInsumos.execute).not.toHaveBeenCalled();
    expect(casos.configurarReceta.listarRecetas).not.toHaveBeenCalled();
    expect(casos.obtenerReceta.execute).not.toHaveBeenCalled();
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

    await expect(
      controller.deleteReceta(bodega, 'servicio-1'),
    ).resolves.toEqual({ data: { servicioId: 'servicio-1' } });
    expect(casos.configurarReceta.eliminarReceta).toHaveBeenCalledWith(
      'consultorio-1',
      'servicio-1',
    );

    const recepcion = { ...bodega, rol: 'RECEPCIONISTA' };
    await expect(
      controller.postReposicion(recepcion, 'insumo-1', dtoReposicion),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      controller.putReceta(recepcion, 'servicio-1', dtoReceta),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      controller.deleteReceta(recepcion, 'servicio-1'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('permite administrar insumos y aplica valores predeterminados en el alta', async () => {
    const { controller, casos } = crearControlador();
    const nuevo = {
      sku: 'OD-001',
      nombre: 'Guantes',
      unidadMedida: 'CAJA',
      stockFisico: 10,
      stockMinimo: 2,
    };

    await expect(controller.postInsumo(bodega, nuevo)).resolves.toEqual({
      data: { id: 'insumo-1' },
    });
    expect(casos.gestionarInsumo.crear).toHaveBeenCalledWith('consultorio-1', {
      ...nuevo,
      categoria: 'GENERAL',
      esCritico: true,
    });

    const datosActualizacion = { nombre: 'Guantes medianos' };
    await expect(
      controller.patchInsumo(bodega, 'insumo-1', datosActualizacion),
    ).resolves.toEqual({ data: { id: 'insumo-1' } });
    expect(casos.gestionarInsumo.actualizar).toHaveBeenCalledWith(
      'consultorio-1',
      'insumo-1',
      datosActualizacion,
    );

    await expect(controller.deleteInsumo(bodega, 'insumo-1')).resolves.toEqual({
      data: { id: 'insumo-1' },
    });
    expect(casos.gestionarInsumo.eliminar).toHaveBeenCalledWith(
      'consultorio-1',
      'insumo-1',
    );
  });

  it('rechaza el alta, edición y baja sin permiso de gestión de inventario', async () => {
    const { controller, casos } = crearControlador();
    const recepcion = { ...bodega, rol: 'RECEPCIONISTA' };
    const dto = {
      sku: 'OD-001',
      nombre: 'Guantes',
      unidadMedida: 'CAJA',
      stockFisico: 10,
      stockMinimo: 2,
    };

    await expect(controller.postInsumo(recepcion, dto)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(
      controller.patchInsumo(recepcion, 'insumo-1', { nombre: 'Guantes' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      controller.deleteInsumo(recepcion, 'insumo-1'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(casos.gestionarInsumo.crear).not.toHaveBeenCalled();
    expect(casos.gestionarInsumo.actualizar).not.toHaveBeenCalled();
    expect(casos.gestionarInsumo.eliminar).not.toHaveBeenCalled();
  });
});
