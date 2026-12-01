export interface CitaAdjuntoRepository {
  reemplazarClaveAdjunto(
    consultorioId: string,
    citaId: string,
    claveNueva: string,
  ): Promise<string | null | undefined>;
  obtenerClaveAdjunto(consultorioId: string, citaId: string): Promise<string | null | undefined>;
}

export const CITA_ADJUNTO_REPOSITORY = Symbol('CITA_ADJUNTO_REPOSITORY');
