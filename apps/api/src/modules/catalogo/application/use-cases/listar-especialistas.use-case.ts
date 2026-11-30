import { CatalogoRepository } from '../../domain/repositories/catalogo.repository';

export class ListarEspecialistasUseCase {
  constructor(private readonly catalogoRepository: CatalogoRepository) {}

  execute(consultorioId: string) {
    return this.catalogoRepository.listarEspecialistasActivos(consultorioId);
  }
}
