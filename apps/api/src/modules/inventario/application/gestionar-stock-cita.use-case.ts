import { Inject, Injectable } from '@nestjs/common';
import { ClienteTransaccional } from './cliente-transaccional';
import { INVENTARIO_REPOSITORY } from './inventario.tokens';
import { InventarioRepository } from './inventario.repository';

@Injectable()
export class GestionarStockCitaUseCase {
  constructor(
    @Inject(INVENTARIO_REPOSITORY)
    private readonly inventario: InventarioRepository,
  ) {}

  reservar(
    cliente: ClienteTransaccional,
    consultorioId: string,
    citaId: string,
    servicioId: string,
  ) {
    return this.inventario.reservarStockCita(
      cliente,
      consultorioId,
      citaId,
      servicioId,
    );
  }

  completar(cliente: ClienteTransaccional, consultorioId: string, citaId: string) {
    return this.inventario.completarStockCita(cliente, consultorioId, citaId);
  }

  liberar(cliente: ClienteTransaccional, consultorioId: string, citaId: string) {
    return this.inventario.liberarStockCita(cliente, consultorioId, citaId);
  }
}
