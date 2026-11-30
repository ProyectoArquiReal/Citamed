import { EstadoApiRepository } from '../../domain/repositories/estado-api.repository';

export class VerificarEstadoApiUseCase {
  constructor(private readonly estadoApiRepository: EstadoApiRepository) {}

  execute(): Promise<Date> {
    return this.estadoApiRepository.consultarHoraActualBaseDatos();
  }
}
