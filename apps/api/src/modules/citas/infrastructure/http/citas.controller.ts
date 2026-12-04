import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
  UseGuards,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from '../../../../shared/auth/current-user.decorator';
import { DatosUsuarioAutenticado } from '../../../../shared/auth/auth.types';
import { JwtAuthGuard } from '../../../../shared/auth/jwt-auth.guard';
import { CambiarEstadoCitaDto } from '../../application/dto/cambiar-estado-cita.dto';
import { ReservarCitaDto } from '../../application/dto/reservar-cita.dto';
import { CambiarEstadoCitaUseCase } from '../../application/use-cases/cambiar-estado-cita.use-case';
import { ListarCitasPorFechaUseCase } from '../../application/use-cases/listar-citas-por-fecha.use-case';
import { ListarCitasPorRangoUseCase } from '../../application/use-cases/listar-citas-por-rango.use-case';
import { ReservarCitaUseCase } from '../../application/use-cases/reservar-cita.use-case';
import { ReservarCitaHttpDto } from './dto/reservar-cita-http.dto';
import { CambiarEstadoCitaHttpDto } from './dto/cambiar-estado-cita-http.dto';
import { GuardarAdjuntoCitaUseCase } from '../../application/use-cases/guardar-adjunto-cita.use-case';
import { ApplicationError } from '../../../../shared/application/application-error';

const TAMANO_MAXIMO_ADJUNTO = 10 * 1024 * 1024;

const uuidPipe = new ParseUUIDPipe({
  exceptionFactory: () =>
    new BadRequestException({
      code: 'INVALID_CITA_ID',
      message: 'El identificador de la cita debe ser un UUID válido.',
    }),
});

@Controller('citas')
@UseGuards(JwtAuthGuard)
export class CitasController {
  constructor(
    private readonly listarCitasPorFecha: ListarCitasPorFechaUseCase,
    private readonly reservarCita: ReservarCitaUseCase,
    private readonly cambiarEstadoCita: CambiarEstadoCitaUseCase,
    private readonly guardarAdjuntoCita: GuardarAdjuntoCitaUseCase,
    private readonly listarCitasPorRango?: ListarCitasPorRangoUseCase,
  ) {}

  @Get()
  async listar(
    @CurrentUser() usuario: DatosUsuarioAutenticado,
    @Query('fecha') fecha?: string,
    @Query('desde') desde?: string,
    @Query('hasta') hasta?: string,
    @Query('especialistaId') especialistaId?: string,
    @Query('servicioId') servicioId?: string,
    @Query('estado') estado?: string,
    @Query('q') q?: string,
  ) {
    // Si se envían ?desde y ?hasta, se resuelve como consulta por período (semana/mes/año/rango).
    if ((desde || hasta) && this.listarCitasPorRango) {
      const data = await this.listarCitasPorRango.execute(usuario.consultorioId, {
        desde,
        hasta,
        especialistaId,
        servicioId,
        estado,
        busqueda: q,
      });
      return { data };
    }

    const data = await this.listarCitasPorFecha.execute(
      usuario.consultorioId,
      fecha,
    );
    return { data };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async reservar(
    @CurrentUser() usuario: DatosUsuarioAutenticado,
    @Body() dto: ReservarCitaHttpDto,
  ) {
    const datos: ReservarCitaDto = {
      especialistaId: dto.especialistaId,
      servicioId: dto.servicioId,
      pacienteNombre: dto.pacienteNombre,
      pacienteDocumento: dto.pacienteDocumento,
      pacienteTelefono: dto.pacienteTelefono,
      pacienteEmail: dto.pacienteEmail,
      fechaInicio: dto.fechaInicio,
      notas: dto.notas,
    };
    const data = await this.reservarCita.execute(
      usuario.consultorioId,
      usuario.sub,
      datos,
    );
    return { data };
  }

  @Patch(':id/estado')
  async cambiarEstado(
    @CurrentUser() usuario: DatosUsuarioAutenticado,
    @Param('id', uuidPipe) id: string,
    @Body() dto: CambiarEstadoCitaHttpDto,
  ) {
    const datos: CambiarEstadoCitaDto = {
      estado: dto.estado,
      motivoCancelacion: dto.motivoCancelacion,
    };
    const data = await this.cambiarEstadoCita.execute(
      usuario.consultorioId,
      id,
      datos,
    );
    return { data };
  }

  @Post(':id/adjunto')
  @UseInterceptors(
    FileInterceptor('archivo', { limits: { fileSize: TAMANO_MAXIMO_ADJUNTO } }),
  )
  async cargarAdjunto(
    @CurrentUser() usuario: DatosUsuarioAutenticado,
    @Param('id', uuidPipe) id: string,
    @UploadedFile() archivo?: Express.Multer.File,
  ) {
    if (!archivo) {
      throw new ApplicationError(400, 'INVALID_CITA_ATTACHMENT', 'Adjunta un archivo PDF.');
    }
    const data = await this.guardarAdjuntoCita.execute(
      usuario.consultorioId,
      id,
      archivo.buffer,
      archivo.mimetype,
    );
    return { data };
  }

  @Get(':id/adjunto')
  async descargarAdjunto(
    @CurrentUser() usuario: DatosUsuarioAutenticado,
    @Param('id', uuidPipe) id: string,
  ) {
    const contenido = await this.guardarAdjuntoCita.abrir(usuario.consultorioId, id);
    return new StreamableFile(contenido, {
      type: 'application/pdf',
      disposition: `attachment; filename="${id}.pdf"`,
    });
  }
}
