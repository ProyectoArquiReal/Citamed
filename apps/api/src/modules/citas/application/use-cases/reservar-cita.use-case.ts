import { ApplicationError } from '../../../../shared/application/application-error';
import { HorarioSolapadoError } from '../../domain/errors/cita.errors';
import { CitaRepository } from '../../domain/repositories/cita.repository';
import { validarHorarioCita } from '../../domain/services/validar-horario-cita';
import { RangoHorario } from '../../domain/value-objects/rango-horario';
import { ReservarCitaDto } from '../dto/reservar-cita.dto';

export class ReservarCitaUseCase {
  constructor(private readonly citaRepository: CitaRepository) {}

  async execute(
    consultorioId: string,
    usuarioId: string,
    datos: ReservarCitaDto,
  ) {
    return this.citaRepository.conTransaccionDelConsultorio(
      consultorioId,
      async (unidadTrabajo) => {
        const especialista = await unidadTrabajo.buscarEspecialistaActivo(
          datos.especialistaId,
        );
        if (!especialista?.activo) {
          throw new ApplicationError(
            404,
            'ESPECIALISTA_NOT_FOUND',
            'El especialista indicado no existe o está inactivo.',
          );
        }

        const servicio = await unidadTrabajo.buscarServicioActivo(datos.servicioId);
        if (!servicio?.activo) {
          throw new ApplicationError(
            404,
            'SERVICIO_NOT_FOUND',
            'El servicio indicado no existe o está inactivo.',
          );
        }

        const rangoHorario = RangoHorario.desdeDuracion(
          datos.fechaInicio,
          Number(servicio.duracionMinutos),
        );

        if (especialista.zonaHoraria && especialista.horarioAtencion) {
          validarHorarioCita(
            new Date(rangoHorario.fechaInicio),
            new Date(rangoHorario.fechaFin),
            especialista.zonaHoraria,
            especialista.horarioAtencion,
            especialista.horarioLaboral,
          );
        }

        const conflicto = await unidadTrabajo.buscarConflictoHorario(
          datos.especialistaId,
          rangoHorario.fechaInicio,
          rangoHorario.fechaFin,
        );
        if (conflicto) {
          throw new HorarioSolapadoError({
            citaId: conflicto.id,
            codigo: conflicto.codigo,
            fechaInicio: conflicto.fechaInicio,
            fechaFin: conflicto.fechaFin,
          });
        }

        const citaCreada = await unidadTrabajo.reservar({
          consultorioId,
          especialistaId: datos.especialistaId,
          servicioId: datos.servicioId,
          usuarioId,
          pacienteNombre: datos.pacienteNombre.trim(),
          pacienteDocumento: datos.pacienteDocumento?.trim() || null,
          pacienteTelefono: datos.pacienteTelefono?.trim() || null,
          pacienteEmail: datos.pacienteEmail?.trim().toLowerCase() || null,
          fechaInicio: rangoHorario.fechaInicio,
          fechaFin: rangoHorario.fechaFin,
          notas: datos.notas?.trim() || null,
        });

        if (servicio.tipo === 'PROCEDIMIENTO') {
          await unidadTrabajo.reservarStockProcedimiento(
            consultorioId,
            citaCreada.id,
            datos.servicioId,
          );
        }

        return {
          ...citaCreada,
          ...(servicio.nombre
            ? {
                servicio: {
                  id: servicio.id,
                  nombre: servicio.nombre,
                  tipo: servicio.tipo,
                },
              }
            : {}),
          ...(especialista.nombreCompleto
            ? {
                especialista: {
                  id: especialista.id,
                  nombreCompleto: especialista.nombreCompleto,
                },
              }
            : {}),
        };
      },
    );
  }
}
