import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import {
  DatosActualizarInsumo,
  DatosCrearInsumo,
  Insumo,
} from '../domain/insumo';
import { InventarioRepository } from './inventario.repository';
import { INVENTARIO_REPOSITORY } from './inventario.tokens';

/**
 * Caso de uso para el ciclo de vida completo de productos/insumos:
 * alta en catálogo, actualización de metadatos/umbral y baja segura.
 */
@Injectable()
export class GestionarInsumoUseCase {
  constructor(
    @Inject(INVENTARIO_REPOSITORY)
    private readonly repository: InventarioRepository,
  ) {}

  async crear(consultorioId: string, datos: DatosCrearInsumo): Promise<Insumo> {
    const sku = datos.sku.trim().toUpperCase();
    const nombre = datos.nombre.trim();
    const unidadMedida = datos.unidadMedida.trim().toUpperCase();
    const categoria = (datos.categoria || 'GENERAL').trim().toUpperCase();

    if (!sku || !nombre || !unidadMedida) {
      throw new BadRequestException({
        code: 'INVALID_INSUMO_DATA',
        message: 'SKU, nombre y unidad de medida son obligatorios.',
      });
    }
    if (datos.stockFisico < 0 || datos.stockMinimo < 0) {
      throw new BadRequestException({
        code: 'INVALID_STOCK_VALUES',
        message: 'El stock inicial y el stock mínimo deben ser mayores o iguales a 0.',
      });
    }

    return this.repository.crearInsumo!(consultorioId, {
      sku,
      nombre,
      categoria,
      unidadMedida,
      stockFisico: Number(datos.stockFisico),
      stockMinimo: Number(datos.stockMinimo),
      esCritico: Boolean(datos.esCritico),
    });
  }

  async actualizar(
    consultorioId: string,
    insumoId: string,
    datos: DatosActualizarInsumo,
  ): Promise<Insumo> {
    if (datos.stockMinimo !== undefined && datos.stockMinimo < 0) {
      throw new BadRequestException({
        code: 'INVALID_STOCK_VALUES',
        message: 'El stock mínimo debe ser mayor o igual a 0.',
      });
    }

    return this.repository.actualizarInsumo!(consultorioId, insumoId, {
      ...(datos.nombre !== undefined ? { nombre: datos.nombre.trim() } : {}),
      ...(datos.categoria !== undefined
        ? { categoria: datos.categoria.trim().toUpperCase() }
        : {}),
      ...(datos.unidadMedida !== undefined
        ? { unidadMedida: datos.unidadMedida.trim().toUpperCase() }
        : {}),
      ...(datos.stockMinimo !== undefined
        ? { stockMinimo: Number(datos.stockMinimo) }
        : {}),
      ...(datos.esCritico !== undefined ? { esCritico: Boolean(datos.esCritico) } : {}),
    });
  }

  async eliminar(consultorioId: string, insumoId: string): Promise<{ id: string }> {
    return this.repository.eliminarInsumo!(consultorioId, insumoId);
  }
}
