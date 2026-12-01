import { Usuario } from '../entities/usuario';
import { CorreoElectronico } from '../value-objects/correo-electronico';

export interface UsuarioRepository {
  buscarUsuariosActivosPorCorreo(email: CorreoElectronico): Promise<Usuario[]>;
  registrarAccesoSiConsultorioActivo(usuario: Usuario): Promise<boolean>;
}

export const USUARIO_REPOSITORY = Symbol('USUARIO_REPOSITORY');
