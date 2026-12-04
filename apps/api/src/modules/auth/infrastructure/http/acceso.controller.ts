import {
  Body,
  Controller,
  ForbiddenException,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import { IniciarSesionDto } from '../../application/dto/iniciar-sesion.dto';
import { IniciarSesionUseCase } from '../../application/use-cases/iniciar-sesion.use-case';
import { IniciarSesionHttpDto } from './iniciar-sesion-http.dto';

@Controller('auth')
export class AccesoController {
  constructor(
    private readonly iniciarSesion: IniciarSesionUseCase,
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

  @Post('register')
  @HttpCode(HttpStatus.FORBIDDEN)
  registrarUsuarioClinica() {
    throw new ForbiddenException('El registro de usuarios está deshabilitado en esta versión.');
  }
}
