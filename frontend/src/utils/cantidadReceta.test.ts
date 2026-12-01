import { describe, expect, it } from 'vitest';
import type { Insumo } from '../types/inventario';
import { esCantidadRecetaValida, evaluarDisponibilidadReceta } from './stock';

// Las recetas reales usan fracciones (ej. 0.3 g de sellador endodóntico).
const sellador = (stockDisponibleReal: number): Insumo => ({
  id: 'sellador',
  nombre: 'Sellador endodóntico',
  unidadMedida: 'G',
  stockFisico: stockDisponibleReal,
  stockComprometido: 0,
  stockDisponibleReal,
  stockMinimo: 0,
  alertaReposicion: false,
});

describe('cantidades de receta', () => {
  it.each([1, 8, 0.3, 0.001, 2.125])('acepta %s', (cantidad) => {
    expect(esCantidadRecetaValida(cantidad)).toBe(true);
  });

  it.each([0, -1, 0.0001, Number.NaN, Number.POSITIVE_INFINITY])('rechaza %s', (cantidad) => {
    expect(esCantidadRecetaValida(cantidad)).toBe(false);
  });

  it('evalúa el stock aunque la receta use decimales', () => {
    const receta = [{ insumoId: 'sellador', cantidadRequerida: 0.3 }];
    expect(evaluarDisponibilidadReceta(receta, [sellador(0.3)])).toBe('DISPONIBLE');
    expect(evaluarDisponibilidadReceta(receta, [sellador(0.2)])).toBe('INSUFICIENTE');
  });
});
