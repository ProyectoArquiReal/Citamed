import { Injectable } from '@nestjs/common';
import { PoolClient } from 'pg';
import { DatabaseService } from '../../../../shared/database/database.service';
import { GestionarStockCitaUseCase } from '../../../inventario/application/gestionar-stock-cita.use-case';
import {
  CitaActualizada,
  CitaEnAgenda,
  CitaCreada,
} from '../../domain/entities/cita';
import { HorarioSolapadoError } from '../../domain/errors/cita.errors';
import {
  CitaParaActualizar,
  CitaRepository,
  ConflictoHorario,
  DatosNuevaCita,
  EspecialistaReservable,
  FiltrosRangoCitas,
  ServicioReservable,
  UnidadTrabajoCita,
} from '../../domain/repositories/cita.repository';
import {
  EstadoCitaValor,
  ESTADOS_QUE_BLOQUEAN_HORARIO,
} from '../../domain/value-objects/estado-cita';
import { FechaAgenda } from '../../domain/value-objects/fecha-agenda';

@Injectable()
export class PostgresCitaRepository implements CitaRepository {
  constructor(
    private readonly db: DatabaseService,
    private readonly gestionarStockCita: GestionarStockCitaUseCase,
  ) {}

  listarPorFecha(
    consultorioId: string,
    fecha: FechaAgenda,
  ): Promise<CitaEnAgenda[]> {
    return this.db.withTenantTx(consultorioId, async (client) => {
      const resultado = await client.query<CitaEnAgenda>(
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
        [fecha.value],
      );
      return resultado.rows;
    });
  }

  /**
   * Consulta las citas de un período inclusivo [desde, hasta] respetando la zona horaria
   * del consultorio y permitiendo filtros opcionales para la vista tipo hoja de cálculo.
   */
  listarPorRango(
    consultorioId: string,
    filtros: FiltrosRangoCitas,
  ): Promise<CitaEnAgenda[]> {
    return this.db.withTenantTx(consultorioId, async (client) => {
      const condiciones: string[] = [
        `c.fecha_inicio >= ($1::date::timestamp AT TIME ZONE cc.zona_horaria)`,
        `c.fecha_inicio < (($2::date + INTERVAL '1 day')::timestamp AT TIME ZONE cc.zona_horaria)`,
      ];
      const parametros: unknown[] = [filtros.desde.value, filtros.hasta.value];

      if (filtros.especialistaId) {
        parametros.push(filtros.especialistaId);
        condiciones.push(`c.especialista_id = $${parametros.length}`);
      }
      if (filtros.servicioId) {
        parametros.push(filtros.servicioId);
        condiciones.push(`c.servicio_id = $${parametros.length}`);
      }
      if (filtros.estado) {
        parametros.push(filtros.estado);
        condiciones.push(`c.estado = $${parametros.length}::estado_cita`);
      }
      if (filtros.busqueda) {
        parametros.push(`%${filtros.busqueda}%`);
        const idx = parametros.length;
        condiciones.push(
          `(c.paciente_nombre ILIKE $${idx} OR c.codigo ILIKE $${idx} OR COALESCE(c.paciente_telefono, '') ILIKE $${idx} OR COALESCE(c.paciente_documento, '') ILIKE $${idx})`,
        );
      }

      const resultado = await client.query<CitaEnAgenda>(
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
         WHERE ${condiciones.join(' AND ')}
         ORDER BY c.fecha_inicio ASC`,
        parametros,
      );
      return resultado.rows;
    });
  }

  conTransaccionDelConsultorio<T>(
    consultorioId: string,
    trabajo: (unidadTrabajo: UnidadTrabajoCita) => Promise<T>,
  ): Promise<T> {
    return this.db.withTenantTx(consultorioId, (client) =>
      trabajo(new PostgresUnidadTrabajoCita(client, this.gestionarStockCita)),
    );
  }
}

class PostgresUnidadTrabajoCita implements UnidadTrabajoCita {
  constructor(
    private readonly cliente: PoolClient,
    private readonly gestionarStockCita: GestionarStockCitaUseCase,
  ) {}

  async buscarEspecialistaActivo(id: string): Promise<EspecialistaReservable | undefined> {
    const resultado = await this.cliente.query<EspecialistaReservable>(
      `SELECT
         e.id,
         e.activo,
         e.nombre_completo AS "nombreCompleto",
         e.horario_laboral AS "horarioLaboral",
         cc.zona_horaria AS "zonaHoraria",
         cc.horario_atencion AS "horarioAtencion"
       FROM especialistas e
       JOIN consultorio_config cc ON cc.id = e.consultorio_id
       WHERE e.id = $1`,
      [id],
    );
    return resultado.rows[0];
  }

  async buscarServicioActivo(id: string): Promise<ServicioReservable | undefined> {
    const resultado = await this.cliente.query<ServicioReservable>(
      `SELECT id, nombre, duracion_minutos AS "duracionMinutos", activo, tipo
       FROM servicios
       WHERE id = $1
       FOR SHARE`,
      [id],
    );
    return resultado.rows[0];
  }

  async buscarConflictoHorario(
    especialistaId: string,
    fechaInicio: string,
    fechaFin: string,
  ): Promise<ConflictoHorario | undefined> {
    const resultado = await this.cliente.query<{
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
      [especialistaId, [...ESTADOS_QUE_BLOQUEAN_HORARIO], fechaInicio, fechaFin],
    );
    const fila = resultado.rows[0];
    return fila
      ? {
          id: fila.id,
          codigo: fila.codigo,
          fechaInicio: fila.fecha_inicio,
          fechaFin: fila.fecha_fin,
        }
      : undefined;
  }

  async reservar(datos: DatosNuevaCita): Promise<CitaCreada> {
    try {
      const resultado = await this.cliente.query<CitaCreada>(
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
          datos.consultorioId,
          datos.especialistaId,
          datos.servicioId,
          datos.usuarioId,
          datos.pacienteNombre,
          datos.pacienteDocumento,
          datos.pacienteTelefono,
          datos.pacienteEmail,
          datos.fechaInicio,
          datos.fechaFin,
          datos.notas,
        ],
      );
      return resultado.rows[0];
    } catch (error) {
      // La restricción EXCLUDE evita la carrera que puede ocurrir tras la consulta previa.
      if (this.codigoErrorPostgres(error) === '23P01') {
        throw new HorarioSolapadoError();
      }
      throw error;
    }
  }

  async buscarCitaParaActualizar(id: string): Promise<CitaParaActualizar | undefined> {
    // El bloqueo mantiene estable el estado y el tipo de servicio mientras decide la transición.
    const resultado = await this.cliente.query<CitaParaActualizar>(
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
      [id],
    );
    return resultado.rows[0];
  }

  async actualizarEstado(
    id: string,
    estado: EstadoCitaValor,
    motivoCancelacion: string | null,
  ): Promise<CitaActualizada> {
    try {
      const resultado = await this.cliente.query<CitaActualizada>(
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
        [estado, motivoCancelacion, id],
      );
      return resultado.rows[0];
    } catch (error) {
      if (this.codigoErrorPostgres(error) === '23P01') {
        throw new HorarioSolapadoError();
      }
      throw error;
    }
  }

  reservarStockProcedimiento(
    consultorioId: string,
    citaId: string,
    servicioId: string,
  ): Promise<void> {
    return this.gestionarStockCita.reservar(
      this.cliente,
      consultorioId,
      citaId,
      servicioId,
    );
  }

  completarStockProcedimiento(
    consultorioId: string,
    citaId: string,
  ): Promise<void> {
    return this.gestionarStockCita.completar(this.cliente, consultorioId, citaId);
  }

  liberarStockProcedimiento(
    consultorioId: string,
    citaId: string,
  ): Promise<void> {
    return this.gestionarStockCita.liberar(this.cliente, consultorioId, citaId);
  }

  private codigoErrorPostgres(error: unknown): string | undefined {
    if (typeof error === 'object' && error !== null && 'code' in error) {
      return String((error as { code?: unknown }).code);
    }
    return undefined;
  }
}
