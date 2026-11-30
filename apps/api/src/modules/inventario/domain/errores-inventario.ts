import { InsumoInsuficiente } from './insumo';

export abstract class ErrorDominioInventario extends Error {
  protected constructor(
    readonly codigo: string,
    message: string,
    readonly detalles?: Record<string, unknown>,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class StockInsuficienteError extends ErrorDominioInventario {
  constructor(readonly faltantes: InsumoInsuficiente[]) {
    super(
      'STOCK_INSUFICIENTE',
      'No hay Stock Disponible Real suficiente para reservar este procedimiento.',
      { faltantes },
    );
  }
}

export class RecetaProcedimientoVaciaError extends ErrorDominioInventario {
  constructor() {
    super(
      'RECETA_PROCEDIMIENTO_VACIA',
      'El procedimiento no tiene una Receta de Procedimiento configurada.',
    );
  }
}

export class ReservaStockCitaNoEncontradaError extends ErrorDominioInventario {
  constructor() {
    super(
      'RESERVA_STOCK_CITA_NO_ENCONTRADA',
      'La cita no tiene una reserva activa de insumos para completar o liberar.',
    );
  }
}

export class StockCitaInconsistenteError extends ErrorDominioInventario {
  constructor(insumoId: string) {
    super(
      'STOCK_CITA_INCONSISTENTE',
      'El saldo de inventario no coincide con la reserva de la cita.',
      { insumoId },
    );
  }
}
