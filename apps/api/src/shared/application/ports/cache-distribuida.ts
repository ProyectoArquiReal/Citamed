export interface CacheDistribuida {
  obtener<T>(clave: string): Promise<T | undefined>;
  guardar(clave: string, valor: unknown, ttlSegundos: number): Promise<void>;
  incrementarVentana(clave: string, ventanaSegundos: number): Promise<number>;
  eliminar(clave: string): Promise<void>;
}

export const CACHE_DISTRIBUIDA = Symbol('CACHE_DISTRIBUIDA');
