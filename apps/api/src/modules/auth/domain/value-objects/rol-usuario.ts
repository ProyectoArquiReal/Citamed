import { RolUsuarioDesconocidoError } from '../errors/rol-usuario.errors';

export type RolUsuarioValor =
  | 'OWNER'
  | 'ADMIN'
  | 'RECEPCION'
  | 'ADMIN_BODEGA'
  | 'ESPECIALISTA';

export class RolUsuario {
  private constructor(readonly value: RolUsuarioValor) {}

  static desdePersistencia(valor: string): RolUsuario {
    const rol = valor === 'RECEPCIONISTA' ? 'RECEPCION' : valor;
    const roles: readonly string[] = [
      'OWNER',
      'ADMIN',
      'RECEPCION',
      'ADMIN_BODEGA',
      'ESPECIALISTA',
    ];
    if (!roles.includes(rol)) {
      throw new RolUsuarioDesconocidoError(valor);
    }
    return new RolUsuario(rol as RolUsuarioValor);
  }
}
