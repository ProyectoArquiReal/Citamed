import { CatalogoRepository } from '../../domain/repositories/catalogo.repository';
import { Servicio } from '../../domain/entities/servicio';
import { CacheDistribuida } from '../../../../shared/application/ports/cache-distribuida';

export class ListarServiciosUseCase {
  constructor(
    private readonly catalogoRepository: CatalogoRepository,
    private readonly cache?: CacheDistribuida,
  ) {}

  async execute(consultorioId: string) {
    const clave = `catalogo:${consultorioId}:servicios`;
    const guardados = await this.cache?.obtener<Servicio[]>(clave);
    if (guardados !== undefined) return guardados;
    const servicios = await this.catalogoRepository.listarServiciosActivos(consultorioId);
    await this.cache?.guardar(clave, servicios, 60);
    return servicios;
  }
}
