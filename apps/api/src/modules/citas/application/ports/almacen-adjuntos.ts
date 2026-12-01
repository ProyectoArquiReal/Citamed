import { Readable } from 'node:stream';

export interface AlmacenAdjuntos {
  guardar(clave: string, contenido: Buffer, tipoContenido: string): Promise<void>;
  abrir(clave: string): Promise<Readable>;
  eliminar(clave: string): Promise<void>;
}

export const ALMACEN_ADJUNTOS = Symbol('ALMACEN_ADJUNTOS');
