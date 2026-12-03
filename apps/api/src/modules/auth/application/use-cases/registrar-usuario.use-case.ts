import { ApplicationError } from '../../../../shared/application/application-error';
import { permisosPorDefectoParaRol } from '../../../../shared/auth/permisos';
import { UsuarioRepository } from '../../domain/repositories/usuario.repository';
import { CorreoElectronico } from '../../domain/value-objects/correo-electronico';
import { RolUsuarioValor } from '../../domain/value-objects/rol-usuario';
import { EmisorToken } from '../ports/emisor-token';
import { VerificadorContrasena } from '../ports/verificador-contrasena';

export interface RegistrarUsuarioDto {
  nombreCompleto: string;
  correoElectronico: string;
  contrasena: string;
  rol?: RolUsuarioValor;
}

const ROLES_AUTOREGISTRO_PERMITIDOS = new Set<RolUsuarioValor>([
  'RECEPCION',
  'ADMIN_BODEGA',
  'ESPECIALISTA',
]);

/**
 * Caso de uso de registro de usuario para una clínica única (instancia single-clinic).
 * Crea la cuenta con contraseña Argon2id, asigna permisos base y emite JWT inmediato.
 */
export class RegistrarUsuarioUseCase {
  constructor(
    private readonly usuarioRepository: UsuarioRepository,
    private readonly verificadorContrasena: VerificadorContrasena,
    private readonly emisorToken: EmisorToken,
  ) {}

  async execute(datos: RegistrarUsuarioDto) {
    const nombreLimpio = datos.nombreCompleto.trim();
    if (nombreLimpio.length < 3) {
      throw new ApplicationError(
        400,
        'INVALID_NAME',
        'Ingresa un nombre completo de al menos 3 caracteres.',
      );
    }

    if (!datos.contrasena || datos.contrasena.length < 8) {
      throw new ApplicationError(
        400,
        'WEAK_PASSWORD',
        'La contraseña debe tener al menos 8 caracteres.',
      );
    }

    if (
      !this.usuarioRepository.registrarUsuarioClinicaUnica ||
      !this.verificadorContrasena.hashear
    ) {
      throw new ApplicationError(
        501,
        'REGISTRATION_UNAVAILABLE',
        'El registro de usuarios no está habilitado en este entorno.',
      );
    }

    const email = CorreoElectronico.from(datos.correoElectronico);
    const rol: RolUsuarioValor =
      datos.rol && ROLES_AUTOREGISTRO_PERMITIDOS.has(datos.rol)
        ? datos.rol
        : 'RECEPCION';
    const permisos = permisosPorDefectoParaRol(rol);
    const hashContrasena = await this.verificadorContrasena.hashear(datos.contrasena);

    const usuario = await this.usuarioRepository.registrarUsuarioClinicaUnica({
      email,
      hashContrasena,
      nombreCompleto: nombreLimpio,
      rol,
      permisos,
    });

    const accessToken = await this.emisorToken.emitir({
      sub: usuario.id,
      consultorioId: usuario.consultorioId,
      email: usuario.correoElectronico.value,
      rol: usuario.rol.value,
      permisos: usuario.permisos,
    });

    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn: 28_800,
      usuario: {
        id: usuario.id,
        consultorioId: usuario.consultorioId,
        email: usuario.correoElectronico.value,
        nombreCompleto: usuario.nombreCompleto,
        rol: usuario.rol.value,
        permisos: usuario.permisos,
      },
    };
  }
}
