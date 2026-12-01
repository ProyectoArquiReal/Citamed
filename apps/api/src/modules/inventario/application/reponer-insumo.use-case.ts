import { Inject, Injectable } from '@nestjs/common';
import { INVENTARIO_REPOSITORY } from './inventario.tokens';
import { InventarioRepository } from './inventario.repository';

@Injectable()
export class ReponerInsumoUseCase {
  constructor(
    @Inject(INVENTARIO_REPOSITORY)
    private readonly inventario: InventarioRepository,
  ) {}

  execute(
    consultorioId: string,
    insumoId: string,
    cantidad: number,
    motivo: string,
  ) {
    return this.inventario.reponerInsumo(
      consultorioId,
      insumoId,
      cantidad,
      motivo,
    );
  }
}
