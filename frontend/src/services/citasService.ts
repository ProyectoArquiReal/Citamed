import axios from 'axios';
import { api } from './api';
import type {
  ApiDataResponse,
  CambiarEstadoCitaRequest,
  CambiarEstadoCitaResponse,
  CitaCreada,
  CitaResumen,
  CrearCitaRequest,
  Especialista,
  Servicio,
} from '../types/agenda';
import { ESPECIALISTAS_MOCK, SERVICIOS_MOCK } from '../mocks/agendaMock';
import { citasMock, crearCitaMock } from '../mocks/citas';
import { fechaLocal } from '../utils/fechas';

// Modo datos de prueba para /agenda mientras el backend (ACM-6 / PR #8) no esté desplegado.
// Para usar la API real: VITE_USE_MOCKS=false en .env
// Regla oficial: solo se usan mocks si se piden explícitamente; si la variable falta
// (p. ej. en producción) siempre se llama a la API real.
export const USANDO_MOCKS = import.meta.env.VITE_USE_MOCKS === 'true';

// Con VITE_MOCK_ERRORES=true el mock falla a propósito para demostrar el manejo de errores.
const MOCK_ERRORES = import.meta.env.VITE_MOCK_ERRORES === 'true';

export class ConflictoAgendaError extends Error {
  readonly status = 409;

  constructor(message: string) {
    super(message);
    this.name = 'ConflictoAgendaError';
  }
}

// La reserva NO se guardó por un motivo distinto a un choque de horario (sin conexión, sesión vencida,
// datos inválidos...). Hereda de ConflictoAgendaError porque es el error que /agendar muestra al usuario
// tal cual: así nunca se confunde con una confirmación (antes aparecía una cita simulada que no existía).
export class ReservaNoRegistradaError extends ConflictoAgendaError {
  constructor(message: string) {
    super(message);
    this.name = 'ReservaNoRegistradaError';
  }
}

// Error con código HTTP simulado, para que el mock se comporte igual que la API real.
export class ErrorMock extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// Traduce cualquier error (axios, 409 de dominio o mock) a un mensaje entendible para recepción.
// `mensajes` permite que cada pantalla personalice un código (ej. 404 en /inventario).
export function mensajeDeError(error: unknown, mensajes: Partial<Record<number, string>> = {}): string {
  let status: number | undefined;
  if (axios.isAxiosError(error)) status = error.response?.status;
  else if (error instanceof ConflictoAgendaError || error instanceof ErrorMock) status = error.status;

  if (status === undefined) return 'No se pudo conectar con el servidor. Revisa tu conexión.';
  const personalizado = mensajes[status];
  // 409: otra recepcionista modificó la misma cita (concurrencia) o regla de negocio del dominio.
  if (status === 409) {
    if (error instanceof ErrorMock && error.message) return error.message;
    const data = axios.isAxiosError(error) ? error.response?.data : undefined;
    if (typeof data?.message === 'string' && data.message.trim()) return data.message;
    return personalizado ?? 'Otra persona modificó esta cita. Actualiza la agenda.';
  }
  if (personalizado) return personalizado;
  if (status === 401) return 'Tu sesión expiró. Vuelve a iniciar sesión.';
  if (status === 403) return 'No tienes permiso para hacer esta acción.';
  if (status === 404) return 'La cita ya no existe.';
  // 422: datos inválidos (ej. cantidad de reposición <= 0). Se muestra el motivo que da el servidor.
  if (status === 422) {
    if (error instanceof ErrorMock) return error.message;
    const data = axios.isAxiosError(error) ? error.response?.data : undefined;
    return typeof data?.message === 'string' ? data.message : 'Revisa los datos ingresados.';
  }
  if (status >= 500) return 'El servidor tuvo un problema. Intenta de nuevo.';
  return `Ocurrió un error (${status}).`;
}

export const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Se usa /servicios en lugar de /api/servicios porque la instancia `api` ya tiene `/api` en su baseURL.
export async function listarServicios(): Promise<Servicio[]> {
  if (USANDO_MOCKS) {
    if (MOCK_ERRORES) throw new ErrorMock(500, 'Error simulado');
    return SERVICIOS_MOCK;
  }

  const response = await api.get<ApiDataResponse<Servicio[]>>('/servicios');
  return response.data.data;
}

export async function listarEspecialistas(): Promise<Especialista[]> {
  if (USANDO_MOCKS) {
    if (MOCK_ERRORES) throw new ErrorMock(500, 'Error simulado');
    return ESPECIALISTAS_MOCK;
  }

  const response = await api.get<ApiDataResponse<Especialista[]>>('/especialistas');
  return response.data.data;
}

// GET /api/citas?fecha=YYYY-MM-DD → { data: CitaResumen[] }  (Tablero Diario /agenda)
export async function listarCitasPorFecha(fecha: string): Promise<CitaResumen[]> {
  if (USANDO_MOCKS) {
    await esperar(500);
    if (MOCK_ERRORES) throw new ErrorMock(500, 'Error simulado');
    return citasMock
      .filter((c) => fechaLocal(c.fechaInicio) === fecha)
      .map((c) => ({ ...c }));
  }
  const response = await api.get<ApiDataResponse<CitaResumen[]>>('/citas', {
    params: { fecha },
  });
  return response.data.data;
}

export interface FiltrosCitasRango {
  especialistaId?: string;
  servicioId?: string;
  estado?: string;
  q?: string;
}

// GET /api/citas?desde=YYYY-MM-DD&hasta=YYYY-MM-DD → consulta por semana, mes, año o rango libre.
export async function listarCitasPorRango(
  desde: string,
  hasta: string,
  filtros: FiltrosCitasRango = {},
): Promise<CitaResumen[]> {
  if (USANDO_MOCKS) {
    await esperar(300);
    if (MOCK_ERRORES) throw new ErrorMock(500, 'Error simulado');
    const q = filtros.q?.trim().toLowerCase();
    return citasMock
      .filter((c) => {
        const f = fechaLocal(c.fechaInicio);
        if (f < desde || f > hasta) return false;
        if (filtros.especialistaId && c.especialista.id !== filtros.especialistaId) return false;
        if (filtros.servicioId && c.servicio.id !== filtros.servicioId) return false;
        if (filtros.estado && c.estado !== filtros.estado) return false;
        if (q) {
          const texto = `${c.pacienteNombre} ${c.codigo} ${c.pacienteTelefono} ${c.especialista.nombreCompleto} ${c.servicio.nombre}`.toLowerCase();
          if (!texto.includes(q)) return false;
        }
        return true;
      })
      .map((c) => ({ ...c }));
  }

  const response = await api.get<ApiDataResponse<CitaResumen[]>>('/citas', {
    params: {
      desde,
      hasta,
      ...(filtros.especialistaId ? { especialistaId: filtros.especialistaId } : {}),
      ...(filtros.servicioId ? { servicioId: filtros.servicioId } : {}),
      ...(filtros.estado ? { estado: filtros.estado } : {}),
      ...(filtros.q?.trim() ? { q: filtros.q.trim() } : {}),
    },
  });
  return response.data.data;
}

// Motivo entendible por el que no se registró la reserva.
function motivoReservaNoRegistrada(error: unknown): string {
  const status = axios.isAxiosError(error) ? error.response?.status : undefined;
  // Sin respuesta no se sabe si el servidor alcanzó a guardarla: se pide revisar antes de repetir.
  if (status === undefined) {
    return 'No se pudo conectar con el servidor. Revisa la agenda de ese día antes de intentarlo otra vez.';
  }
  const datos: unknown = axios.isAxiosError(error) ? error.response?.data : undefined;
  if (
    (status === 400 || status === 404 || status === 422) &&
    typeof datos === 'object' && datos !== null && 'message' in datos && typeof datos.message === 'string'
  ) {
    return `No se registró la cita: ${datos.message}`;
  }
  return `No se registró la cita. ${mensajeDeError(error)}`;
}

export async function crearCita(payload: CrearCitaRequest): Promise<CitaResumen> {
  if (USANDO_MOCKS) {
    await esperar(500);
    if (MOCK_ERRORES) throw new ErrorMock(500, 'Error simulado');
    return crearCitaMock(payload);
  }

  try {
    const response = await api.post<ApiDataResponse<CitaCreada>>('/citas', payload);
    return response.data.data;
  } catch (error) {
    // El backend responde 409 Conflict ante solapamiento de agenda (EXCLUDE USING gist) o stock insuficiente.
    if (axios.isAxiosError(error) && error.response?.status === 409) {
      const backendMessage =
        typeof error.response.data === 'object' &&
        error.response.data !== null &&
        'message' in error.response.data &&
        typeof error.response.data.message === 'string'
          ? error.response.data.message
          : 'No se pudo reservar la cita por conflicto de horario o disponibilidad de insumos.';

      throw new ConflictoAgendaError(backendMessage);
    }

    throw new ReservaNoRegistradaError(motivoReservaNoRegistrada(error));
  }
}

// PATCH /api/citas/:id/estado → { data: { id, codigo, estado, updatedAt } }  (T3.3 - ACM-12)
// Un 409 aquí significa que otra recepcionista cambió la misma cita antes (concurrencia):
// la UI no lo oculta, avisa y pide actualizar la agenda (ver mensajeDeError).
export async function cambiarEstadoCita(
  id: string,
  payload: CambiarEstadoCitaRequest,
): Promise<CambiarEstadoCitaResponse> {
  if (USANDO_MOCKS) {
    await esperar(800);
    if (MOCK_ERRORES) throw new ErrorMock(409, 'Error simulado');
    const cita = citasMock.find((c) => c.id === id);
    if (!cita) throw new ErrorMock(404, 'Cita no encontrada');
    if (cita.estado !== 'RESERVADA') throw new ErrorMock(409, 'La cita ya no está reservada');
    cita.estado = payload.estado;
    return { id: cita.id, codigo: cita.codigo, estado: cita.estado, updatedAt: new Date().toISOString() };
  }
  const response = await api.patch<ApiDataResponse<CambiarEstadoCitaResponse>>(
    `/citas/${encodeURIComponent(id)}/estado`,
    payload,
  );
  return response.data.data;
}
