import { ApplicationError } from '../../../../shared/application/application-error';
import { UsuarioRepository } from '../../domain/repositories/usuario.repository';
import { CorreoElectronico } from '../../domain/value-objects/correo-electronico';
import { VerificadorContrasena } from '../ports/verificador-contrasena';
import { EmisorToken } from '../ports/emisor-token';
import { IniciarSesionDto } from '../dto/iniciar-sesion.dto';

export class IniciarSesionUseCase {
  constructor(
    private readonly usuarioRepository: UsuarioRepository,
    private readonly verificadorContrasena: VerificadorContrasena,
    private readonly emisorToken: EmisorToken,
  ) {}

  async execute(datos: IniciarSesionDto) {
    const usuarios = await this.usuarioRepository.buscarUsuariosActivosPorCorreo(
      CorreoElectronico.paraBusqueda(datos.correoElectronico),
    );

    if (usuarios.length > 1) {
      throw new ApplicationError(
        400,
        'AMBIGUOUS_EMAIL',
        'El correo existe en más de un consultorio; el inicio de sesión requiere identificar el consultorio.',
      );
    }

    const usuario = usuarios[0];
    if (
      !usuario ||
      !(await this.verificadorContrasena.verificar(usuario.hashContrasena, datos.contrasena))
    ) {
      throw this.credencialesInvalidas();
    }
    if (usuario.mfaHabilitado) {
      throw new ApplicationError(
        401,
        'MFA_REQUIRED',
        'Esta cuenta requiere un flujo MFA que aún no está disponible en esta versión.',
      );
    }

    if (!(await this.usuarioRepository.registrarAccesoSiConsultorioActivo(usuario))) {
      throw this.credencialesInvalidas();
    }

    const accessToken = await this.emisorToken.emitir({
      sub: usuario.id,
      consultorioId: usuario.consultorioId,
      email: usuario.correoElectronico.value,
      rol: usuario.rol.value,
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
      },
    };
  }

  private credencialesInvalidas(): ApplicationError {
    return new ApplicationError(
      401,
      'INVALID_CREDENTIALS',
      'Credenciales inválidas o usuario inactivo.',
    );
  }
}
