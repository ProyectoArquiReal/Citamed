import axios from 'axios';
import { api } from './api';
import type {
  ApiDataResponse,
  CitaResumen,
  CrearCitaRequest,
  Especialista,
  Servicio,
} from '../types/agenda';

export class ConflictoAgendaError extends Error {
  readonly status = 409;

  constructor(message: string) {
    super(message);
    this.name = 'ConflictoAgendaError';
  }
}

// Se usa /servicios en lugar de /api/servicios porque la instancia `api` ya tiene `/api` en su baseURL.
export async function listarServicios(): Promise<Servicio[]> {
  const response = await api.get<ApiDataResponse<Servicio[]>>('/servicios');
  return response.data.data;
}

export async function listarEspecialistas(): Promise<Especialista[]> {
  const response = await api.get<ApiDataResponse<Especialista[]>>('/especialistas');
  return response.data.data;
}

export async function listarCitasPorFecha(fecha: string): Promise<CitaResumen[]> {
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