import { ApplicationError } from '../../../../shared/application/application-error';
import { Cita } from '../../domain/entities/cita';
import { CitaRepository } from '../../domain/repositories/cita.repository';
import { CodigoCita } from '../../domain/value-objects/codigo-cita';
import { EstadoCita } from '../../domain/value-objects/estado-cita';
import { CambiarEstadoCitaDto } from '../dto/cambiar-estado-cita.dto';

export class CambiarEstadoCitaUseCase {
  constructor(private readonly citaRepository: CitaRepository) {}

  async execute(
    consultorioId: string,
    citaId: string,
    datos: CambiarEstadoCitaDto,
  ) {
    return this.citaRepository.conTransaccionDelConsultorio(
      consultorioId,
      async (unidadTrabajo) => {
        const actual = await unidadTrabajo.buscarCitaParaActualizar(citaId);
        if (!actual) {
          throw new ApplicationError(
            404,
            'CITA_NOT_FOUND',
            'La cita especificada no existe en este consultorio.',
          );
        }

        const cita = new Cita(
          actual.id,
          CodigoCita.from(actual.codigo),
          EstadoCita.from(actual.estado),
        );
        const nuevoEstado = EstadoCita.from(datos.estado);
        cita.cambiarEstado(nuevoEstado);

        if (
          nuevoEstado.value === 'COMPLETADA' &&
          actual.tipoServicio === 'PROCEDIMIENTO' &&
          actual.estado !== 'RESERVADA' &&
          actual.estado !== 'COMPLETADA'
        ) {
          throw new ApplicationError(
            409,
            'PROCEDIMIENTO_NO_RESERVADO',
            'No se puede completar un procedimiento que no tiene una reserva confirmada de stock.',
          );
        }

        if (actual.tipoServicio === 'PROCEDIMIENTO') {
          if (nuevoEstado.value === 'RESERVADA') {
            await unidadTrabajo.reservarStockProcedimiento(
              consultorioId,
              actual.id,
              actual.servicioId,
            );
          } else if (
            nuevoEstado.value === 'COMPLETADA' &&
            actual.estado !== 'COMPLETADA'
          ) {
            await unidadTrabajo.completarStockProcedimiento(
              consultorioId,
              actual.id,
            );
          } else if (
            nuevoEstado.value === 'CANCELADA' &&
            actual.estado === 'RESERVADA'
          ) {
            await unidadTrabajo.liberarStockProcedimiento(
              consultorioId,
              actual.id,
            );
          }
        }

        return unidadTrabajo.actualizarEstado(
          citaId,
          cita.estado.value,
          datos.motivoCancelacion ?? null,
        );
      },
    );
  }
}
