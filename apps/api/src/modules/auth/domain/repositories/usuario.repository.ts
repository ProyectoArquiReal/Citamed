import { PermisoSistema } from '../../../../shared/auth/permisos';
import { Usuario } from '../entities/usuario';
import { CorreoElectronico } from '../value-objects/correo-electronico';
import { RolUsuarioValor } from '../value-objects/rol-usuario';

export interface DatosRegistroUsuario {
  email: CorreoElectronico;
  hashContrasena: string;
  nombreCompleto: string;
  rol: RolUsuarioValor;
  permisos: PermisoSistema[];
}

export interface UsuarioRepository {
  buscarUsuariosActivosPorCorreo(email: CorreoElectronico): Promise<Usuario[]>;
  registrarAccesoSiConsultorioActivo(usuario: Usuario): Promise<boolean>;
  registrarUsuarioClinicaUnica?(datos: DatosRegistroUsuario): Promise<Usuario>;
}

export const USUARIO_REPOSITORY = Symbol('USUARIO_REPOSITORY');
