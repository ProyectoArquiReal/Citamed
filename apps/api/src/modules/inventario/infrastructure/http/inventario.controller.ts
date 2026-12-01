import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Body,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../../../shared/auth/current-user.decorator';
import { AuthUserPayload } from '../../../../shared/auth/auth.types';
import { JwtAuthGuard } from '../../../../shared/auth/jwt-auth.guard';
import { ConfigurarRecetaUseCase } from '../../application/configurar-receta.use-case';
import { ListarInsumosUseCase } from '../../application/listar-insumos.use-case';
import { ObtenerRecetaUseCase } from '../../application/obtener-receta.use-case';
import { ReponerInsumoUseCase } from '../../application/reponer-insumo.use-case';
import { ConfigurarRecetaDto } from './dto/configurar-receta.dto';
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
  ) {}

  @Get('insumos')
  async getInsumos(@CurrentUser() user: AuthUserPayload) {
    const data = await this.listarInsumos.execute(user.consultorioId);
    return { data };
  }

  @Post('insumos/:id/reponer')
  @HttpCode(HttpStatus.OK)
  async postReposicion(
    @CurrentUser() user: AuthUserPayload,
    @Param('id', uuidPipe) id: string,
    @Body() dto: ReponerInsumoDto,
  ) {
    this.exigirRolBodega(user);
    const data = await this.reponerInsumo.execute(
      user.consultorioId,
      id,
      dto.cantidad,
      dto.motivo,
    );
    return { data };
  }

  @Get('servicios/:id/receta')
  async getReceta(
    @CurrentUser() user: AuthUserPayload,
    @Param('id', uuidPipe) servicioId: string,
  ) {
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
    this.exigirRolBodega(user);
    const items = await this.configurarReceta.execute(
      user.consultorioId,
      servicioId,
      dto.items,
    );
    return { items };
  }

  private exigirRolBodega(user: AuthUserPayload): void {
    if (user.rol !== 'ADMIN_BODEGA') {
      throw new ForbiddenException({
        code: 'FORBIDDEN_ROLE',
        message: 'Solo ADMIN_BODEGA puede reponer insumos o editar recetas.',
      });
    }
  }
}
