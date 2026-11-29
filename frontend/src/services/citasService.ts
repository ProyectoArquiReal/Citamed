import axios from 'axios';
import { api } from './api';
import type {
  ApiDataResponse,
  CitaResumen,
  CrearCitaRequest,
  Especialista,
  Servicio,
} from '../types/agenda';
import { citasMock } from '../mocks/citas';
import { fechaLocal } from '../utils/fechas';

// Modo datos de prueba para /agenda mientras el backend (ACM-6 / PR #8) no esté desplegado.
// Para usar la API real: VITE_USE_MOCKS=false en .env
export const USANDO_MOCKS = import.meta.env.VITE_USE_MOCKS !== 'false';

// Con VITE_MOCK_ERRORES=true el mock falla a propósito para demostrar el manejo de errores.
const MOCK_ERRORES = import.meta.env.VITE_MOCK_ERRORES === 'true';

export class ConflictoAgendaError extends Error {
  readonly status = 409;

  constructor(message: string) {
    super(message);
    this.name = 'ConflictoAgendaError';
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
export function mensajeDeError(error: unknown): string {
  let status: number | undefined;
  if (axios.isAxiosError(error)) status = error.response?.status;
  else if (error instanceof ConflictoAgendaError || error instanceof ErrorMock) status = error.status;

  if (status === undefined) return 'No se pudo conectar con el servidor. Revisa tu conexión.';
  if (status === 401) return 'Tu sesión expiró. Vuelve a iniciar sesión.';
  if (status === 403) return 'No tienes permiso para hacer esta acción.';
  if (status === 404) return 'La cita ya no existe.';
  // 409: otra recepcionista modificó la misma cita (concurrencia) o no hay stock/horario.
  if (status === 409) return 'Otra persona modificó esta cita. Actualiza la agenda.';
  if (status >= 500) return 'El servidor tuvo un problema. Intenta de nuevo.';
  return `Ocurrió un error (${status}).`;
}

export const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Se usa /servicios en lugar de /api/servicios porque la instancia `api` ya tiene `/api` en su baseURL.
export async function listarServicios(): Promise<Servicio[]> {
  const response = await api.get<ApiDataResponse<Servicio[]>>('/servicios');
  return response.data.data;
}

export async function listarEspecialistas(): Promise<Especialista[]> {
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

export async function crearCita(payload: CrearCitaRequest): Promise<CitaResumen> {
  try {
    const response = await api.post<ApiDataResponse<CitaResumen>>('/citas', payload);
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

    throw error;
  }
}

// PATCH /api/citas/:id/estado  (T3.3 - ACM-12)
// Puede devolver la cita actualizada o nada (204), según cómo lo implemente el backend.
export async function cambiarEstado(id: string, estado: EstadoCita): Promise<Cita | undefined> {
  if (USANDO_MOCKS) {
    await esperar(800);
    if (MOCK_ERRORES) throw new ErrorMock(409, "Error simulado");
    const cita = citasMock.find((c) => c.id === id);
    if (!cita) throw new ErrorMock(404, "Cita no encontrada");
    cita.estado = estado;
    return { ...cita };
  }
  const { data } = await api.patch<Cita | undefined>(`/citas/${encodeURIComponent(id)}/estado`, { estado });
  return data || undefined;
}
