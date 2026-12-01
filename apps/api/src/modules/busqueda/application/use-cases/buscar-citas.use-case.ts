import { ApplicationError } from '../../../../shared/application/application-error';
import { BusquedaCitasRepository } from '../../domain/repositories/busqueda-citas.repository';

export class BuscarCitasUseCase {
  constructor(private readonly repositorio: BusquedaCitasRepository) {}

  execute(consultorioId: string, termino: string) {
    const consulta = termino.trim();
    if (consulta.length < 2 || consulta.length > 100) {
      throw new ApplicationError(
        400,
        'INVALID_SEARCH_QUERY',
        'El término de búsqueda debe tener entre 2 y 100 caracteres.',
      );
    }
    return this.repositorio.buscar(consultorioId, consulta);
  }
}
