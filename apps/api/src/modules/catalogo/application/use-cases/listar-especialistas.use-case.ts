import { CatalogoRepository } from '../../domain/repositories/catalogo.repository';
import { Especialista } from '../../domain/entities/especialista';
import { CacheDistribuida } from '../../../../shared/application/ports/cache-distribuida';

export class ListarEspecialistasUseCase {
  constructor(
    private readonly catalogoRepository: CatalogoRepository,
    private readonly cache?: CacheDistribuida,
  ) {}

  async execute(consultorioId: string) {
    const clave = `catalogo:${consultorioId}:especialistas`;
    const guardados = await this.cache?.obtener<Especialista[]>(clave);
    if (guardados !== undefined) return guardados;
    const especialistas = await this.catalogoRepository.listarEspecialistasActivos(consultorioId);
    await this.cache?.guardar(clave, especialistas, 60);
    return especialistas;
  }
}
