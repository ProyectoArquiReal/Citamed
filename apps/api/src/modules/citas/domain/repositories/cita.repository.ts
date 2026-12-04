import {
  CitaActualizada,
  CitaEnAgenda,
  CitaCreada,
} from '../entities/cita';
import { EstadoCitaValor } from '../value-objects/estado-cita';
import { FechaAgenda } from '../value-objects/fecha-agenda';

export interface EspecialistaReservable {
  id: string;
  activo: boolean;
  nombreCompleto?: string;
  horarioLaboral?: unknown;
  zonaHoraria?: string;
  horarioAtencion?: unknown;
}

export interface ServicioReservable {
  id: string;
  nombre?: string;
  duracionMinutos: number;
  activo: boolean;
  tipo: string;
}

export interface ConflictoHorario {
  id: string;
  codigo: string;
  fechaInicio: Date;
  fechaFin: Date;
}

export interface DatosNuevaCita {
  consultorioId: string;
  especialistaId: string;
  servicioId: string;
  usuarioId: string;
  pacienteNombre: string;
  pacienteDocumento: string | null;
  pacienteTelefono: string | null;
  pacienteEmail: string | null;
  fechaInicio: string;
  fechaFin: string;
  notas: string | null;
}

export interface CitaParaActualizar {
  id: string;
  codigo: string;
  estado: string;
  servicioId: string;
  tipoServicio: string;
}

export interface UnidadTrabajoCita {
  buscarEspecialistaActivo(id: string): Promise<EspecialistaReservable | undefined>;
  buscarServicioActivo(id: string): Promise<ServicioReservable | undefined>;
  buscarConflictoHorario(
    especialistaId: string,
    fechaInicio: string,
    fechaFin: string,
  ): Promise<ConflictoHorario | undefined>;
  reservar(datos: DatosNuevaCita): Promise<CitaCreada>;
  buscarCitaParaActualizar(id: string): Promise<CitaParaActualizar | undefined>;
  actualizarEstado(
    id: string,
    estado: EstadoCitaValor,
    motivoCancelacion: string | null,
  ): Promise<CitaActualizada>;
  reservarStockProcedimiento(
    consultorioId: string,
    citaId: string,
    servicioId: string,
  ): Promise<void>;
  completarStockProcedimiento(
    consultorioId: string,
    citaId: string,
  ): Promise<void>;
  liberarStockProcedimiento(
    consultorioId: string,
    citaId: string,
  ): Promise<void>;
}

/**
 * Filtros soportados para consultas de agenda por período (día, semana, mes, año o rango).
 */
export interface FiltrosRangoCitas {
  desde: FechaAgenda;
  hasta: FechaAgenda;
  especialistaId?: string;
  servicioId?: string;
  estado?: EstadoCitaValor;
  busqueda?: string;
}

export interface CitaRepository {
  listarPorFecha(consultorioId: string, fecha: FechaAgenda): Promise<CitaEnAgenda[]>;
  listarPorRango?(
    consultorioId: string,
    filtros: FiltrosRangoCitas,
  ): Promise<CitaEnAgenda[]>;
  conTransaccionDelConsultorio<T>(
    consultorioId: string,
    trabajo: (unidadTrabajo: UnidadTrabajoCita) => Promise<T>,
  ): Promise<T>;
}

export const CITA_REPOSITORY = Symbol('CITA_REPOSITORY');
