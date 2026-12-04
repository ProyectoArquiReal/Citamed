import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { AuthUserPayload } from '../../../../shared/auth/auth.types';
import { CurrentUser } from '../../../../shared/auth/current-user.decorator';
import { JwtAuthGuard } from '../../../../shared/auth/jwt-auth.guard';
import {
  CATALOGO_PERMISOS,
  PermisoSistema,
  tienePermiso,
} from '../../../../shared/auth/permisos';
import { AdministracionService } from '../../application/administracion.service';
import {
  ActualizarEspecialistaDto,
  ActualizarHorarioEspecialistaDto,
  ActualizarServicioDto,
  ActualizarUsuarioAdminDto,
  CrearEspecialistaDto,
  CrearServicioDto,
  CrearUsuarioAdminDto,
} from './dto/administracion.dto';

const uuidPipe = new ParseUUIDPipe({
  exceptionFactory: () =>
    new BadRequestException({
      code: 'INVALID_ID',
      message: 'El identificador debe ser un UUID válido.',
    }),
});

/**
 * Controlador de administración de clínica única:
 * usuarios/permisos, especialistas/horarios y servicios clínicos.
 */
@Controller('admin')
@UseGuards(JwtAuthGuard)
export class AdministracionController {
  constructor(private readonly service: AdministracionService) {}

  @Get('permisos')
  listarCatalogoPermisos() {
    return { data: CATALOGO_PERMISOS };
  }

  // --- Usuarios y Permisos ---

  @Get('usuarios')
  async listarUsuarios(@CurrentUser() user: AuthUserPayload) {
    this.exigirPermiso(user, 'usuarios:gestionar');
    const data = await this.service.listarUsuarios(user.consultorioId);
    return { data };
  }

  @Post('usuarios')
  @HttpCode(HttpStatus.CREATED)
  async crearUsuario(
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: CrearUsuarioAdminDto,
  ) {
    this.exigirPermiso(user, 'usuarios:gestionar');
    const data = await this.service.crearUsuario(user.consultorioId, dto);
    return { data };
  }

  @Patch('usuarios/:id')
  async actualizarUsuario(
    @CurrentUser() user: AuthUserPayload,
    @Param('id', uuidPipe) id: string,
    @Body() dto: ActualizarUsuarioAdminDto,
  ) {
    this.exigirPermiso(user, 'usuarios:gestionar');
    const data = await this.service.actualizarUsuario(
      user.consultorioId,
      user.sub,
      id,
      dto,
    );
    return { data };
  }

  @Delete('usuarios/:id')
  async desactivarUsuario(
    @CurrentUser() user: AuthUserPayload,
    @Param('id', uuidPipe) id: string,
  ) {
    this.exigirPermiso(user, 'usuarios:gestionar');
    const data = await this.service.desactivarUsuario(
      user.consultorioId,
      user.sub,
      id,
    );
    return { data };
  }

  // --- Especialistas y Horarios Laborales ---

  @Get('especialistas')
  async listarEspecialistas(@CurrentUser() user: AuthUserPayload) {
    this.exigirPermisoEspecialistasOHorarios(user);
    const data = await this.service.listarEspecialistas(user.consultorioId);
    return { data };
  }

  @Post('especialistas')
  @HttpCode(HttpStatus.CREATED)
  async crearEspecialista(
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: CrearEspecialistaDto,
  ) {
    this.exigirPermiso(user, 'especialistas:gestionar');
    const data = await this.service.crearEspecialista(user.consultorioId, dto);
    return { data };
  }

  @Patch('especialistas/:id')
  async actualizarEspecialista(
    @CurrentUser() user: AuthUserPayload,
    @Param('id', uuidPipe) id: string,
    @Body() dto: ActualizarEspecialistaDto,
  ) {
    this.exigirPermiso(user, 'especialistas:gestionar');
    const data = await this.service.actualizarEspecialista(
      user.consultorioId,
      id,
      dto,
    );
    return { data };
  }

  @Patch('especialistas/:id/horario')
  async actualizarHorarioEspecialista(
    @CurrentUser() user: AuthUserPayload,
    @Param('id', uuidPipe) id: string,
    @Body() dto: ActualizarHorarioEspecialistaDto,
  ) {
    this.exigirPermiso(user, 'horarios:gestionar');
    const data = await this.service.actualizarHorarioEspecialista(
      user.consultorioId,
      id,
      dto.horarioLaboral,
    );
    return { data };
  }

  @Delete('especialistas/:id')
  async desactivarEspecialista(
    @CurrentUser() user: AuthUserPayload,
    @Param('id', uuidPipe) id: string,
  ) {
    this.exigirPermiso(user, 'especialistas:gestionar');
    const data = await this.service.desactivarEspecialista(user.consultorioId, id);
    return { data };
  }

  // --- Servicios Clínicos ---

  @Get('servicios')
  async listarServicios(@CurrentUser() user: AuthUserPayload) {
    this.exigirPermiso(user, 'servicios:gestionar');
    const data = await this.service.listarServicios(user.consultorioId);
    return { data };
  }

  @Post('servicios')
  @HttpCode(HttpStatus.CREATED)
  async crearServicio(
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: CrearServicioDto,
  ) {
    this.exigirPermiso(user, 'servicios:gestionar');
    const data = await this.service.crearServicio(user.consultorioId, dto);
    return { data };
  }

  @Patch('servicios/:id')
  async actualizarServicio(
    @CurrentUser() user: AuthUserPayload,
    @Param('id', uuidPipe) id: string,
    @Body() dto: ActualizarServicioDto,
  ) {
    this.exigirPermiso(user, 'servicios:gestionar');
    const data = await this.service.actualizarServicio(
      user.consultorioId,
      id,
      dto,
    );
    return { data };
  }

  @Delete('servicios/:id')
  async desactivarServicio(
    @CurrentUser() user: AuthUserPayload,
    @Param('id', uuidPipe) id: string,
  ) {
    this.exigirPermiso(user, 'servicios:gestionar');
    const data = await this.service.desactivarServicio(user.consultorioId, id);
    return { data };
  }

  private exigirPermiso(user: AuthUserPayload, permiso: PermisoSistema): void {
    if (!tienePermiso(user, permiso)) {
      throw new ForbiddenException({
        code: 'FORBIDDEN_PERMISSION',
        message: `No tienes el permiso requerido (${permiso}) para realizar esta acción.`,
      });
    }
  }

  private exigirPermisoEspecialistasOHorarios(user: AuthUserPayload): void {
    if (
      !tienePermiso(user, 'especialistas:gestionar') &&
      !tienePermiso(user, 'horarios:gestionar')
    ) {
      throw new ForbiddenException({
        code: 'FORBIDDEN_PERMISSION',
        message:
          'No tienes permiso para consultar los especialistas y sus horarios.',
      });
    }
  }
}
