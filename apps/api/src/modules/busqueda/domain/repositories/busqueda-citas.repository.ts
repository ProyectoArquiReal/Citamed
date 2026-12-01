import { CitaEncontrada } from '../entities/cita-encontrada';

export interface BusquedaCitasRepository {
  buscar(consultorioId: string, termino: string): Promise<CitaEncontrada[]>;
}

export const BUSQUEDA_CITAS_REPOSITORY = Symbol('BUSQUEDA_CITAS_REPOSITORY');
