import { CatalogoRepository } from '../../domain/repositories/catalogo.repository';

export class ListarServiciosUseCase {
  constructor(private readonly catalogoRepository: CatalogoRepository) {}

  execute(consultorioId: string) {
    return this.catalogoRepository.listarServiciosActivos(consultorioId);
  }
}
