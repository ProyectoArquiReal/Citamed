import { CorreoElectronico } from '../value-objects/correo-electronico';
import { RolUsuario, RolUsuarioValor } from '../value-objects/rol-usuario';

export class Usuario {
  constructor(
    readonly id: string,
    readonly consultorioId: string,
    readonly correoElectronico: CorreoElectronico,
    readonly hashContrasena: string,
    readonly nombreCompleto: string,
    readonly rol: RolUsuario,
    readonly mfaHabilitado: boolean,
  ) {}
}

export interface DatosTokenUsuario {
  sub: string;
  consultorioId: string;
  email: string;
  rol: RolUsuarioValor;
}
