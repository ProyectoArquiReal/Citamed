import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../../../shared/auth/current-user.decorator';
import { DatosUsuarioAutenticado } from '../../../../shared/auth/auth.types';
import { JwtAuthGuard } from '../../../../shared/auth/jwt-auth.guard';
import { BuscarCitasUseCase } from '../../application/use-cases/buscar-citas.use-case';

@Controller('busqueda')
@UseGuards(JwtAuthGuard)
export class BusquedaController {
  constructor(private readonly buscarCitas: BuscarCitasUseCase) {}

  @Get()
  async buscar(
    @CurrentUser() usuario: DatosUsuarioAutenticado,
    @Query('q') termino = '',
  ) {
    const data = await this.buscarCitas.execute(usuario.consultorioId, termino);
    return { data };
  }
}
