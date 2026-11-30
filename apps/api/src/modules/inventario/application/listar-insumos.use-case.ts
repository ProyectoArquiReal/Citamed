import { Inject, Injectable } from '@nestjs/common';
import { INVENTARIO_REPOSITORY } from './inventario.tokens';
import { InventarioRepository } from './inventario.repository';

@Injectable()
export class ListarInsumosUseCase {
  constructor(
    @Inject(INVENTARIO_REPOSITORY)
    private readonly inventario: InventarioRepository,
  ) {}

  execute(consultorioId: string) {
    return this.inventario.listarInsumos(consultorioId);
  }
}
