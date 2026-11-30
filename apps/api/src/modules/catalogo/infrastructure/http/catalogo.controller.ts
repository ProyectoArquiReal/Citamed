import { Controller, Get, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../../../shared/auth/current-user.decorator';
import { DatosUsuarioAutenticado } from '../../../../shared/auth/auth.types';
import { JwtAuthGuard } from '../../../../shared/auth/jwt-auth.guard';
import { ListarServiciosUseCase } from '../../application/use-cases/listar-servicios.use-case';
import { ListarEspecialistasUseCase } from '../../application/use-cases/listar-especialistas.use-case';

@Controller()
@UseGuards(JwtAuthGuard)
export class CatalogoController {
  constructor(
    private readonly listarServiciosUseCase: ListarServiciosUseCase,
    private readonly listarEspecialistasUseCase: ListarEspecialistasUseCase,
  ) {}

  @Get('servicios')
  async listarServicios(@CurrentUser() usuario: DatosUsuarioAutenticado) {
    const data = await this.listarServiciosUseCase.execute(usuario.consultorioId);
    return { data };
  }

  @Get('especialistas')
  async listarEspecialistas(@CurrentUser() usuario: DatosUsuarioAutenticado) {
    const data = await this.listarEspecialistasUseCase.execute(usuario.consultorioId);
    return { data };
  }
}
