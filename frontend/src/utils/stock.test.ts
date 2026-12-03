import { describe, expect, it } from 'vitest';
import type { Insumo, RecetaItem } from '../types/inventario';
import { evaluarDisponibilidadReceta, formatearUnidadMedida, nivelStock } from './stock';

// Pruebas unitarias del semáforo de stock y evaluación de disponibilidad de receta en /agendar.
const crearInsumo = (
  stockDisponibleReal: number,
  stockMinimo = 6,
  alertaReposicion = false,
): Insumo => ({
  id: 'ins-1',
  nombre: 'Resina compuesta',
  unidadMedida: 'unidad',
  stockFisico: stockDisponibleReal,
  stockComprometido: 0,
  stockDisponibleReal,
  stockMinimo,
  esCritico: true,
  alertaReposicion,
});

describe('utilidades de stock', () => {
  it('clasifica el nivel de stock en CRITICO, BAJO y OK según alertaReposicion y umbral', () => {
    expect(nivelStock(crearInsumo(5, 6, true))).toBe('CRITICO');
    expect(nivelStock(crearInsumo(6, 6, false))).toBe('BAJO');
    expect(nivelStock(crearInsumo(9, 6, false))).toBe('BAJO');
    expect(nivelStock(crearInsumo(10, 6, false))).toBe('OK');
  });

  it('evalúa la disponibilidad de una receta frente al inventario actual', () => {
    const insumos = [crearInsumo(3, 2)];

    expect(evaluarDisponibilidadReceta([], insumos)).toBe('SIN_INSUMOS');
    expect(
      evaluarDisponibilidadReceta(
        [{ insumoId: 'ins-1', nombre: 'Resina', cantidadRequerida: 2 }],
        insumos,
      ),
    ).toBe('DISPONIBLE');
    expect(
      evaluarDisponibilidadReceta(
        [{ insumoId: 'ins-1', nombre: 'Resina', cantidadRequerida: 4 }],
        insumos,
      ),
    ).toBe('INSUFICIENTE');

    const recetaInvalida: RecetaItem[] = [
      { insumoId: 'inexistente', nombre: 'Otro', cantidadRequerida: 1 },
    ];
    expect(evaluarDisponibilidadReceta(recetaInvalida, insumos)).toBe('NO_VERIFICADO');
  });

  it('pluraliza correctamente las unidades de medida y conserva abreviaturas invariables', () => {
    expect(formatearUnidadMedida('CARTUCHO', 1)).toBe('cartucho');
    expect(formatearUnidadMedida('CARTUCHO', 12)).toBe('cartuchos');
    expect(formatearUnidadMedida('UNIDAD', 5)).toBe('unidades');
    expect(formatearUnidadMedida('ML', 240)).toBe('ml');
    expect(formatearUnidadMedida('G', 10)).toBe('g');
    expect(formatearUnidadMedida('TUBO', 3)).toBe('tubos');
  });
});
