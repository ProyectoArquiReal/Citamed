import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { IniciarSesionDto } from '../../application/dto/iniciar-sesion.dto';
import { IniciarSesionUseCase } from '../../application/use-cases/iniciar-sesion.use-case';
import { RegistrarUsuarioUseCase } from '../../application/use-cases/registrar-usuario.use-case';
import { IniciarSesionHttpDto } from './iniciar-sesion-http.dto';
import { RegistrarUsuarioHttpDto } from './registrar-usuario-http.dto';

@Controller('auth')
export class AccesoController {
  constructor(
    private readonly iniciarSesion: IniciarSesionUseCase,
    private readonly registrarUsuario?: RegistrarUsuarioUseCase,
  ) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async iniciarSesionUsuario(@Body() dto: IniciarSesionHttpDto) {
    const datos: IniciarSesionDto = {
      correoElectronico: dto.email,
      contrasena: dto.password,
    };
    const resultado = await this.iniciarSesion.execute(datos);
    return {
      accessToken: resultado.accessToken,
      tokenType: resultado.tokenType,
      expiresIn: resultado.expiresIn,
      user: resultado.usuario,
    };
  }

  /**
   * Registro abierto de personal en la instancia de clínica única.
   */
  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  async registrarUsuarioClinica(@Body() dto: RegistrarUsuarioHttpDto) {
    const resultado = await this.registrarUsuario!.execute({
      nombreCompleto: dto.nombreCompleto,
      correoElectronico: dto.email,
      contrasena: dto.password,
      rol: dto.rol,
    });
    return {
      accessToken: resultado.accessToken,
      tokenType: resultado.tokenType,
      expiresIn: resultado.expiresIn,
      user: resultado.usuario,
    };
  }
}
