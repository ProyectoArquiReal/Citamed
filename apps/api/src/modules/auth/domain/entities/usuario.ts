import {
  normalizarPermisos,
  PermisoSistema,
} from '../../../../shared/auth/permisos';
import { CorreoElectronico } from '../value-objects/correo-electronico';
import { RolUsuario, RolUsuarioValor } from '../value-objects/rol-usuario';

export class Usuario {
  readonly permisos: PermisoSistema[];

  constructor(
    readonly id: string,
    readonly consultorioId: string,
    readonly correoElectronico: CorreoElectronico,
    readonly hashContrasena: string,
    readonly nombreCompleto: string,
    readonly rol: RolUsuario,
    readonly mfaHabilitado: boolean,
    permisos?: readonly string[],
  ) {
    // Si la fila no tiene permisos personalizados, deriva los permisos base del rol.
    this.permisos = normalizarPermisos(permisos, rol.value);
  }
}

export interface DatosTokenUsuario {
  sub: string;
  consultorioId: string;
  email: string;
  rol: RolUsuarioValor;
  permisos?: PermisoSistema[];
}
