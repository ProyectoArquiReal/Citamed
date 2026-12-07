import { ApplicationError } from '../../../../shared/application/application-error';
import { CitaRepository } from '../../domain/repositories/cita.repository';
import { FechaAgenda } from '../../domain/value-objects/fecha-agenda';

export class ListarCitasPorFechaUseCase {
  constructor(private readonly citaRepository: CitaRepository) {}

  async execute(consultorioId: string, fecha?: string) {
    if (!fecha) {
      throw this.fechaInvalida();
    }
    return this.citaRepository.listarPorFecha(
      consultorioId,
      FechaAgenda.from(fecha),
    );
  }

  private fechaInvalida(): ApplicationError {
    return new ApplicationError(
      400,
      'INVALID_DATE_FORMAT',
      'El parámetro fecha (?fecha=YYYY-MM-DD) es obligatorio y debe contener una fecha válida.',
    );
  }
}
