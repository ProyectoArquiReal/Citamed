export interface IntentosInicioSesion {
  incrementar(correoElectronico: string, ventanaSegundos: number): Promise<number>;
  limpiar(correoElectronico: string): Promise<void>;
}

export const INTENTOS_INICIO_SESION = Symbol('INTENTOS_INICIO_SESION');
