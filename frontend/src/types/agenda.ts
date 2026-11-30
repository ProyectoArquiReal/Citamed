export type TipoServicio = 'VALORACION' | 'PROCEDIMIENTO';

export type EstadoCita = 'RESERVADA' | 'COMPLETADA' | 'CANCELADA';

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

// Respuesta de POST /api/citas: `servicio` y `especialista` pueden faltar (ver completarCita).
export type CitaCreada = Omit<CitaResumen, 'servicio' | 'especialista'> &
  Partial<Pick<CitaResumen, 'servicio' | 'especialista'>>;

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