export type TipoServicio = 'VALORACION' | 'PROCEDIMIENTO';

export type EstadoCita =
  | 'PENDIENTE_CONFIRMACION'
  | 'RESERVADA'
  | 'REQUIERE_REPOSICION'
  | 'EN_ATENCION'
  | 'COMPLETADA'
  | 'CANCELADA'
  | 'EXPIRADA';

export interface Servicio {
  id: string;
  codigo: string;
  nombre: string;
  descripcion: string;
  duracionMinutos: number;
  tipo: TipoServicio;
  precioBase: number;
  requiereInsumos: boolean;
}

export interface Especialista {
  id: string;
  nombreCompleto: string;
  especialidad: string;
  horarioLaboral?: HorarioLaboral;
}

export interface HorarioLaboral {
  dias: number[];
  inicio: string;
  fin: string;
}

export interface CrearCitaRequest {
  fechaInicio: string; // ISO 8601 con zona horaria, ej: 2026-11-28T10:00:00-05:00
  pacienteNombre: string;
  pacienteTelefono: string;
  pacienteDocumento?: string; // Opcional según contrato congelado
  servicioId: string;
  especialistaId: string;
}

export interface CitaResumen {
  id: string;
  codigo: string;
  fechaInicio: string;
  fechaFin: string;
  pacienteNombre: string;
  pacienteTelefono: string;
  pacienteDocumento: string | null;
  estado: EstadoCita;
  servicio: Pick<Servicio, 'id' | 'nombre' | 'tipo'>;
  especialista: Pick<Especialista, 'id' | 'nombreCompleto'>;
}

// POST /api/citas devuelve la misma estructura de detalle que usa la agenda.
export type CitaCreada = CitaResumen;

export interface ApiDataResponse<T> {
  data: T;
}

// PATCH /api/citas/:id/estado (contrato oficial §1.3) — solo transiciones desde RESERVADA.
export interface CambiarEstadoCitaRequest {
  estado: Exclude<EstadoCita, 'RESERVADA'>;
  motivoCancelacion?: string;
}

export interface CambiarEstadoCitaResponse {
  id: string;
  codigo: string;
  estado: EstadoCita;
  updatedAt: string;
}
