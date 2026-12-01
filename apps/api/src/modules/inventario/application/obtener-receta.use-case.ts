import { Inject, Injectable } from '@nestjs/common';
import { INVENTARIO_REPOSITORY } from './inventario.tokens';
import { InventarioRepository } from './inventario.repository';

@Injectable()
export class ObtenerRecetaUseCase {
  constructor(
    @Inject(INVENTARIO_REPOSITORY)
    private readonly inventario: InventarioRepository,
  ) {}

  execute(consultorioId: string, servicioId: string) {
    return this.inventario.obtenerReceta(consultorioId, servicioId);
  }
}
