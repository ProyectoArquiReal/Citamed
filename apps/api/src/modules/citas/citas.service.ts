import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../../shared/database/database.service';
import { GestionarStockCitaUseCase } from '../inventario/application/gestionar-stock-cita.use-case';
import { ErrorDominioInventario } from '../inventario/domain/errores-inventario';
import { CreateCitaDto } from './dto/create-cita.dto';
import { UpdateEstadoCitaDto } from './dto/update-estado-cita.dto';

const ESTADOS_QUE_BLOQUEAN_HORARIO = [
  'PENDIENTE_CONFIRMACION',
  'RESERVADA',
  'EN_ATENCION',
] as const;

function isValidDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function postgresErrorCode(error: unknown): string | undefined {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    return String((error as { code?: unknown }).code);
  }
  return undefined;
}

@Injectable()
export class CitasService {
  constructor(
    private readonly db: DatabaseService,
    private readonly gestionarStockCita: GestionarStockCitaUseCase,
  ) {}

  async listarPorFecha(consultorioId: string, fecha?: string) {
    if (!fecha || !isValidDateOnly(fecha)) {
      throw new BadRequestException({
        code: 'INVALID_DATE_FORMAT',
        message: 'El parámetro query ?fecha=YYYY-MM-DD es obligatorio y debe ser una fecha válida.',
      });
    }

    // Filtra el día completo en la zona horaria del consultorio (ej. America/Guayaquil)
    // convirtiendo los límites locales a TIMESTAMPTZ para comparar contra UTC almacenado.
    return this.db.withTenantTx(consultorioId, async (client) => {
      const result = await client.query(
        `SELECT
           c.id,
           c.codigo,
           c.estado,
           c.fecha_inicio AS "fechaInicio",
           c.fecha_fin AS "fechaFin",
           c.paciente_nombre AS "pacienteNombre",
           c.paciente_documento AS "pacienteDocumento",
           c.paciente_telefono AS "pacienteTelefono",
           c.paciente_email AS "pacienteEmail",
           c.notas,
           json_build_object(
             'id', e.id,
             'nombreCompleto', e.nombre_completo,
             'especialidad', e.especialidad,
             'sillonOCabina', e.sillon_o_cabina
           ) AS especialista,
           json_build_object(
             'id', s.id,
             'codigo', s.codigo,
             'nombre', s.nombre,
             'tipo', s.tipo,
             'duracionMinutos', s.duracion_minutos
           ) AS servicio
         FROM citas c
         JOIN consultorio_config cc
           ON cc.id = c.consultorio_id
         JOIN especialistas e
           ON e.id = c.especialista_id
          AND e.consultorio_id = c.consultorio_id
         JOIN servicios s
           ON s.id = c.servicio_id
          AND s.consultorio_id = c.consultorio_id
         WHERE c.fecha_inicio >= ($1::date::timestamp AT TIME ZONE cc.zona_horaria)
           AND c.fecha_inicio < (($1::date + INTERVAL '1 day')::timestamp AT TIME ZONE cc.zona_horaria)
         ORDER BY c.fecha_inicio ASC`,
        [fecha],
      );
      return result.rows;
    });
  }

  async crearCita(
    consultorioId: string,
    usuarioId: string,
    dto: CreateCitaDto,
  ) {
    return this.conTraducirErroresInventario(() =>
      this.db.withTenantTx(consultorioId, async (client) => {
      const especialista = await client.query<{
        id: string;
        activo: boolean;
      }>(
        'SELECT id, activo FROM especialistas WHERE id = $1',
        [dto.especialistaId],
      );
      if (!especialista.rows[0]?.activo) {
        throw new NotFoundException({
          code: 'ESPECIALISTA_NOT_FOUND',
          message: 'El especialista indicado no existe o está inactivo.',
        });
      }

      const servicio = await client.query<{
        id: string;
        duracion_minutos: number;
        activo: boolean;
        tipo: string;
      }>(
        'SELECT id, duracion_minutos, activo, tipo FROM servicios WHERE id = $1 FOR SHARE',
        [dto.servicioId],
      );
      if (!servicio.rows[0]?.activo) {
        throw new NotFoundException({
          code: 'SERVICIO_NOT_FOUND',
          message: 'El servicio indicado no existe o está inactivo.',
        });
      }

      const start = new Date(dto.fechaInicio);
      if (Number.isNaN(start.getTime())) {
        throw new BadRequestException({
          code: 'INVALID_START_DATE',
          message: 'fechaInicio debe ser una fecha ISO-8601 válida con zona horaria.',
        });
      }
      const end = new Date(
        start.getTime() + Number(servicio.rows[0].duracion_minutos) * 60_000,
      );

      // Doble protección anti-solapamiento:
      // 1) Consulta previa con tstzrange ('[)') para devolver detalle de la cita en conflicto.
      // 2) Garantía física en PostgreSQL (EXCLUDE USING gist -> SQLSTATE 23P01) ante concurrencia real.
      const overlap = await client.query<{
        id: string;
        codigo: string;
        fecha_inicio: Date;
        fecha_fin: Date;
      }>(
        `SELECT id, codigo, fecha_inicio, fecha_fin
         FROM citas
         WHERE especialista_id = $1
           AND estado = ANY($2::estado_cita[])
           AND tstzrange(fecha_inicio, fecha_fin, '[)')
               && tstzrange($3::timestamptz, $4::timestamptz, '[)')
         LIMIT 1`,
        [
          dto.especialistaId,
          [...ESTADOS_QUE_BLOQUEAN_HORARIO],
          start.toISOString(),
          end.toISOString(),
        ],
      );

      if (overlap.rows[0]) {
        const conflict = overlap.rows[0];
        throw new ConflictException({
          code: 'SCHEDULE_OVERLAP',
          message: `El especialista ya tiene una cita (${conflict.codigo}) que se solapa con el horario solicitado.`,
          conflict: {
            citaId: conflict.id,
            codigo: conflict.codigo,
            fechaInicio: conflict.fecha_inicio,
            fechaFin: conflict.fecha_fin,
          },
        });
      }

      try {
        const inserted = await client.query(
          `INSERT INTO citas (
             consultorio_id,
             especialista_id,
             servicio_id,
             creado_por,
             paciente_nombre,
             paciente_documento,
             paciente_telefono,
             paciente_email,
             fecha_inicio,
             fecha_fin,
             estado,
             notas
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'RESERVADA', $11)
           RETURNING
             id,
             codigo,
             estado,
             especialista_id AS "especialistaId",
             servicio_id AS "servicioId",
             paciente_nombre AS "pacienteNombre",
             paciente_documento AS "pacienteDocumento",
             paciente_telefono AS "pacienteTelefono",
             paciente_email AS "pacienteEmail",
             fecha_inicio AS "fechaInicio",
             fecha_fin AS "fechaFin",
             notas,
             created_at AS "createdAt"`,
          [
            consultorioId,
            dto.especialistaId,
            dto.servicioId,
            usuarioId,
            dto.pacienteNombre.trim(),
            dto.pacienteDocumento?.trim() || null,
            dto.pacienteTelefono?.trim() || null,
            dto.pacienteEmail?.trim().toLowerCase() || null,
            start.toISOString(),
            end.toISOString(),
            dto.notas?.trim() || null,
          ],
        );
        const cita = inserted.rows[0];
        if (servicio.rows[0].tipo === 'PROCEDIMIENTO') {
          // La cita y sus compromisos de stock comparten esta transacción:
          // un faltante revierte también la reserva de horario recién insertada.
          await this.gestionarStockCita.reservar(
            client,
            consultorioId,
            cita.id,
            dto.servicioId,
          );
        }
        return cita;
      } catch (error) {
        if (postgresErrorCode(error) === '23P01') {
          throw new ConflictException({
            code: 'SCHEDULE_OVERLAP',
            message: 'El horario seleccionado acaba de ser ocupado para este especialista.',
          });
        }
        throw error;
      }
      }),
    );
  }

  async actualizarEstado(
    consultorioId: string,
    citaId: string,
    estado: UpdateEstadoCitaDto,
  ) {
    return this.conTraducirErroresInventario(() =>
      this.db.withTenantTx(consultorioId, async (client) => {
      // FOR UPDATE bloquea la fila de la cita durante la transacción para evitar
      // transiciones concurrentes contradictorias; version + 1 mantiene trazabilidad optimista.
      const current = await client.query<{
        id: string;
        codigo: string;
        estado: string;
        servicioId: string;
        tipoServicio: string;
      }>(
        `SELECT
           c.id,
           c.codigo,
           c.estado,
           c.servicio_id AS "servicioId",
           s.tipo AS "tipoServicio"
         FROM citas c
         JOIN servicios s
           ON s.consultorio_id = c.consultorio_id
          AND s.id = c.servicio_id
         WHERE c.id = $1
         FOR UPDATE OF c, s`,
        [citaId],
      );

      const cita = current.rows[0];
      if (!cita) {
        throw new NotFoundException({
          code: 'CITA_NOT_FOUND',
          message: 'La cita especificada no existe en este consultorio.',
        });
      }

      if (
        ['COMPLETADA', 'CANCELADA'].includes(cita.estado) &&
        cita.estado !== estado.estado
      ) {
        throw new ConflictException({
          code: 'INVALID_STATE_TRANSITION',
          message: `No se puede cambiar una cita en estado ${cita.estado} a ${estado.estado}.`,
        });
      }

      if (
        estado.estado === 'COMPLETADA' &&
        cita.tipoServicio === 'PROCEDIMIENTO' &&
        cita.estado !== 'RESERVADA' &&
        cita.estado !== 'COMPLETADA'
      ) {
        throw new ConflictException({
          code: 'PROCEDIMIENTO_NO_RESERVADO',
          message: 'No se puede completar un procedimiento que no tiene una reserva confirmada de stock.',
        });
      }

      if (cita.tipoServicio === 'PROCEDIMIENTO') {
        if (estado.estado === 'RESERVADA') {
          // La operación es idempotente si la cita ya tenía una reserva activa.
          await this.gestionarStockCita.reservar(
            client,
            consultorioId,
            cita.id,
            cita.servicioId,
          );
        } else if (
          estado.estado === 'COMPLETADA' &&
          cita.estado !== 'COMPLETADA'
        ) {
          await this.gestionarStockCita.completar(
            client,
            consultorioId,
            cita.id,
          );
        } else if (
          estado.estado === 'CANCELADA' &&
          cita.estado === 'RESERVADA'
        ) {
          await this.gestionarStockCita.liberar(
            client,
            consultorioId,
            cita.id,
          );
        }
      }

      try {
        const updated = await client.query(
          `UPDATE citas
           SET estado = $1::estado_cita,
               motivo_cancelacion = CASE
                 WHEN $1::estado_cita = 'CANCELADA'::estado_cita
                   THEN COALESCE($2, motivo_cancelacion)
                 ELSE motivo_cancelacion
               END,
               version = version + 1
           WHERE id = $3
           RETURNING
             id,
             codigo,
             estado,
             fecha_inicio AS "fechaInicio",
             fecha_fin AS "fechaFin",
             motivo_cancelacion AS "motivoCancelacion",
             updated_at AS "updatedAt"`,
          [estado.estado, estado.motivoCancelacion ?? null, citaId],
        );
        return updated.rows[0];
      } catch (error) {
        // Si una cita no bloqueante (ej. EXPIRADA) intenta pasar a RESERVADA sobre una franja ocupada,
        // PostgreSQL dispara 23P01 (ex_citas_sin_solapamiento) y se traduce a 409 Conflict.
        if (postgresErrorCode(error) === '23P01') {
          throw new ConflictException({
            code: 'SCHEDULE_OVERLAP',
            message: 'No se puede activar esta cita porque el horario ya está ocupado para el especialista.',
          });
        }
        throw error;
      }
      }),
    );
  }

  private async conTraducirErroresInventario<T>(
    operacion: () => Promise<T>,
  ): Promise<T> {
    try {
      return await operacion();
    } catch (error) {
      if (error instanceof ErrorDominioInventario) {
        throw new ConflictException({
          code: error.codigo,
          message: error.message,
          ...error.detalles,
        });
      }
      throw error;
    }
  }
}
