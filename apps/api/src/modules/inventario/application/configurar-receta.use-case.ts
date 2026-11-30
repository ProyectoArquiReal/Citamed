import { Inject, Injectable } from '@nestjs/common';
import { RecetaItem } from '../domain/insumo';
import { INVENTARIO_REPOSITORY } from './inventario.tokens';
import { InventarioRepository } from './inventario.repository';

@Injectable()
export class ConfigurarRecetaUseCase {
  constructor(
    @Inject(INVENTARIO_REPOSITORY)
    private readonly inventario: InventarioRepository,
  ) {}

  execute(consultorioId: string, servicioId: string, items: RecetaItem[]) {
    return this.inventario.configurarReceta(
      consultorioId,
      servicioId,
      items,
    );
  }
}
