import { describe, expect, it } from 'vitest';
import {
  alertaReposicion,
  stockDisponibleReal,
} from './insumo';
import {
  RecetaProcedimientoVaciaError,
  ReservaStockCitaNoEncontradaError,
  StockCitaInconsistenteError,
  StockInsuficienteError,
} from './errores-inventario';

describe('Reglas de stock del dominio', () => {
  it('calcula stock disponible y marca reposición solo bajo el mínimo', () => {
    expect(stockDisponibleReal(12.345, 2.111)).toBe(10.234);
    expect(alertaReposicion(9, 10)).toBe(true);
    expect(alertaReposicion(10, 10)).toBe(false);
  });

  it('expone errores de dominio con código y detalle para conflictos', () => {
    const faltante = {
      insumoId: 'insumo-1',
      nombre: 'Anestesia',
      cantidadRequerida: 2,
      stockDisponibleReal: 1,
    };
    const insuficiente = new StockInsuficienteError([faltante]);

    expect(insuficiente.codigo).toBe('STOCK_INSUFICIENTE');
    expect(insuficiente.detalles).toEqual({ faltantes: [faltante] });
    expect(new RecetaProcedimientoVaciaError().codigo).toBe('RECETA_PROCEDIMIENTO_VACIA');
    expect(new ReservaStockCitaNoEncontradaError().codigo).toBe(
      'RESERVA_STOCK_CITA_NO_ENCONTRADA',
    );
    expect(new StockCitaInconsistenteError('insumo-1').detalles).toEqual({
      insumoId: 'insumo-1',
    });
  });
});
