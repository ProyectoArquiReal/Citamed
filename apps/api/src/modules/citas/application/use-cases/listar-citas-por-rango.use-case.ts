import { ApplicationError } from '../../../../shared/application/application-error';
import {
  CitaRepository,
  FiltrosRangoCitas,
} from '../../domain/repositories/cita.repository';
import { EstadoCitaValor, ESTADOS_CITA } from '../../domain/value-objects/estado-cita';
import { FechaAgenda } from '../../domain/value-objects/fecha-agenda';

export interface ConsultarRangoCitasInput {
  desde?: string;
  hasta?: string;
  especialistaId?: string;
  servicioId?: string;
  estado?: string;
  busqueda?: string;
}

const MAX_DIAS_RANGO = 366;
const ESTADOS_VALIDOS = new Set<string>(ESTADOS_CITA);
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Caso de uso para consultar citas dentro de un período inclusivo [desde, hasta].
 * Soporta vistas de semana, mes, año y rangos personalizados con filtros opcionales.
 */
export class ListarCitasPorRangoUseCase {
  constructor(private readonly citaRepository: CitaRepository) {}

  async execute(consultorioId: string, input: ConsultarRangoCitasInput) {
    if (!input.desde || !input.hasta) {
      throw new ApplicationError(
        400,
        'INVALID_DATE_RANGE',
        'Los parámetros ?desde=YYYY-MM-DD y ?hasta=YYYY-MM-DD son obligatorios.',
      );
    }

    const desde = FechaAgenda.from(input.desde);
    const hasta = FechaAgenda.from(input.hasta);

    const msInicio = Date.parse(`${desde.value}T00:00:00Z`);
    const msFin = Date.parse(`${hasta.value}T00:00:00Z`);

    if (msFin < msInicio) {
      throw new ApplicationError(
        400,
        'INVALID_DATE_RANGE',
        'La fecha "hasta" no puede ser anterior a la fecha "desde".',
      );
    }

    const dias = Math.floor((msFin - msInicio) / 86_400_000) + 1;
    if (dias > MAX_DIAS_RANGO) {
      throw new ApplicationError(
        400,
        'DATE_RANGE_TOO_LARGE',
        `El rango máximo permitido es de ${MAX_DIAS_RANGO} días (un año).`,
      );
    }

    if (input.especialistaId && !UUID_REGEX.test(input.especialistaId)) {
      throw new ApplicationError(
        400,
        'INVALID_SPECIALIST_ID',
        'El parámetro especialistaId debe contener un UUID válido.',
      );
    }

    if (input.servicioId && !UUID_REGEX.test(input.servicioId)) {
      throw new ApplicationError(
        400,
        'INVALID_SERVICE_ID',
        'El parámetro servicioId debe contener un UUID válido.',
      );
    }

    let estadoNormalizado: EstadoCitaValor | undefined;
    if (input.estado) {
      const upper = input.estado.trim().toUpperCase();
      if (!ESTADOS_VALIDOS.has(upper)) {
        throw new ApplicationError(
          400,
          'INVALID_CITA_STATUS',
          'El parámetro estado no es un estado de cita válido.',
        );
      }
      estadoNormalizado = upper as EstadoCitaValor;
    }

    const filtros: FiltrosRangoCitas = {
      desde,
      hasta,
      especialistaId: input.especialistaId,
      servicioId: input.servicioId,
      estado: estadoNormalizado,
      busqueda: input.busqueda?.trim() || undefined,
    };

    if (!this.citaRepository.listarPorRango) {
      return this.citaRepository.listarPorFecha(consultorioId, desde);
    }

    return this.citaRepository.listarPorRango(consultorioId, filtros);
  }
}
