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
  Put,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../../../shared/auth/current-user.decorator';
import { AuthUserPayload } from '../../../../shared/auth/auth.types';
import { JwtAuthGuard } from '../../../../shared/auth/jwt-auth.guard';
import { tienePermiso } from '../../../../shared/auth/permisos';
import { ConfigurarRecetaUseCase } from '../../application/configurar-receta.use-case';
import { GestionarInsumoUseCase } from '../../application/gestionar-insumo.use-case';
import { ListarInsumosUseCase } from '../../application/listar-insumos.use-case';
import { ObtenerRecetaUseCase } from '../../application/obtener-receta.use-case';
import { ReponerInsumoUseCase } from '../../application/reponer-insumo.use-case';
import { ConfigurarRecetaDto } from './dto/configurar-receta.dto';
import { ActualizarInsumoDto, CrearInsumoDto } from './dto/gestionar-insumo.dto';
import { ReponerInsumoDto } from './dto/reponer-insumo.dto';

const uuidPipe = new ParseUUIDPipe({
  exceptionFactory: () =>
    new BadRequestException({
      code: 'INVALID_ID',
      message: 'El identificador debe ser un UUID válido.',
    }),
});

@Controller()
@UseGuards(JwtAuthGuard)
export class InventarioController {
  constructor(
    private readonly listarInsumos: ListarInsumosUseCase,
    private readonly reponerInsumo: ReponerInsumoUseCase,
    private readonly obtenerReceta: ObtenerRecetaUseCase,
    private readonly configurarReceta: ConfigurarRecetaUseCase,
    private readonly gestionarInsumo?: GestionarInsumoUseCase,
  ) {}

  @Get('insumos')
  async getInsumos(@CurrentUser() user: AuthUserPayload) {
    this.exigirPermisoLectura(user);
    const data = await this.listarInsumos.execute(user.consultorioId);
    return { data };
  }

  @Post('insumos')
  @HttpCode(HttpStatus.CREATED)
  async postInsumo(
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: CrearInsumoDto,
  ) {
    this.exigirPermisoGestion(user);
    const data = await this.gestionarInsumo!.crear(user.consultorioId, {
      sku: dto.sku,
      nombre: dto.nombre,
      categoria: dto.categoria ?? 'GENERAL',
      unidadMedida: dto.unidadMedida,
      stockFisico: dto.stockFisico,
      stockMinimo: dto.stockMinimo,
      esCritico: dto.esCritico ?? true,
    });
    return { data };
  }

  @Patch('insumos/:id')
  @HttpCode(HttpStatus.OK)
  async patchInsumo(
    @CurrentUser() user: AuthUserPayload,
    @Param('id', uuidPipe) id: string,
    @Body() dto: ActualizarInsumoDto,
  ) {
    this.exigirPermisoGestion(user);
    const data = await this.gestionarInsumo!.actualizar(user.consultorioId, id, dto);
    return { data };
  }

  @Delete('insumos/:id')
  @HttpCode(HttpStatus.OK)
  async deleteInsumo(
    @CurrentUser() user: AuthUserPayload,
    @Param('id', uuidPipe) id: string,
  ) {
    this.exigirPermisoGestion(user);
    const data = await this.gestionarInsumo!.eliminar(user.consultorioId, id);
    return { data };
  }

  @Post('insumos/:id/reponer')
  @HttpCode(HttpStatus.OK)
  async postReposicion(
    @CurrentUser() user: AuthUserPayload,
    @Param('id', uuidPipe) id: string,
    @Body() dto: ReponerInsumoDto,
  ) {
    this.exigirPermisoGestion(user);
    const data = await this.reponerInsumo.execute(
      user.consultorioId,
      id,
      dto.cantidad,
      dto.motivo,
    );
    return { data };
  }

  @Get('recetas')
  async getRecetas(@CurrentUser() user: AuthUserPayload) {
    this.exigirPermisoLectura(user);
    const data = await this.configurarReceta.listarRecetas(user.consultorioId);
    return { data };
  }

  @Get('servicios/:id/receta')
  async getReceta(
    @CurrentUser() user: AuthUserPayload,
    @Param('id', uuidPipe) servicioId: string,
  ) {
    this.exigirPermisoLectura(user);
    const items = await this.obtenerReceta.execute(
      user.consultorioId,
      servicioId,
    );
    return { items };
  }

  @Put('servicios/:id/receta')
  @HttpCode(HttpStatus.OK)
  async putReceta(
    @CurrentUser() user: AuthUserPayload,
    @Param('id', uuidPipe) servicioId: string,
    @Body() dto: ConfigurarRecetaDto,
  ) {
    this.exigirPermisoGestion(user);
    const items = await this.configurarReceta.execute(
      user.consultorioId,
      servicioId,
      dto.items,
    );
    return { items };
  }

  @Delete('servicios/:id/receta')
  @HttpCode(HttpStatus.OK)
  async deleteReceta(
    @CurrentUser() user: AuthUserPayload,
    @Param('id', uuidPipe) servicioId: string,
  ) {
    this.exigirPermisoGestion(user);
    const data = await this.configurarReceta.eliminarReceta(
      user.consultorioId,
      servicioId,
    );
    return { data };
  }

  private exigirPermisoLectura(user: AuthUserPayload): void {
    if (!tienePermiso(user, 'inventario:ver')) {
      throw new ForbiddenException({
        code: 'FORBIDDEN_ROLE',
        message: 'No tienes permiso para consultar el inventario o las recetas.',
      });
    }
  }

  private exigirPermisoGestion(user: AuthUserPayload): void {
    if (!tienePermiso(user, 'inventario:gestionar')) {
      throw new ForbiddenException({
        code: 'FORBIDDEN_ROLE',
        message: 'No tienes permiso para gestionar productos, reponer insumos o editar recetas.',
      });
    }
  }
}
