import { DatosTokenUsuario } from '../../domain/entities/usuario';

export interface EmisorToken {
  emitir(datos: DatosTokenUsuario): Promise<string>;
}

export const EMISOR_TOKEN = Symbol('EMISOR_TOKEN');
