import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../../../../shared/database/database.service';
import { CitaEncontrada } from '../../domain/entities/cita-encontrada';
import { BusquedaCitasRepository } from '../../domain/repositories/busqueda-citas.repository';

// Vector Full-Text Search en español (respaldo nativo de PostgreSQL FTS con índice GIN
// creado en 0005_persistencia_poliglota.sql, ideal para servidores con <= 1-2 GB de RAM).
const VECTOR_CITA = `to_tsvector(
  'spanish',
  COALESCE(c.paciente_nombre, '') || ' ' ||
  COALESCE(c.paciente_documento, '') || ' ' ||
  COALESCE(c.paciente_telefono, '') || ' ' ||
  COALESCE(c.paciente_email, '') || ' ' ||
  COALESCE(c.notas, '')
)`;

// Ejecuta búsqueda por código CITA-XXX o texto libre siempre dentro de withTenantTx (RLS).
@Injectable()
export class PostgresBusquedaCitasRepository implements BusquedaCitasRepository {
  constructor(private readonly db: DatabaseService) {}

  buscar(consultorioId: string, termino: string): Promise<CitaEncontrada[]> {
    return this.db.withTenantTx(consultorioId, async (client) => {
      const resultado = await client.query<CitaEncontrada>(
        `SELECT
           c.id,
           c.codigo,
           c.estado,
           c.fecha_inicio AS "fechaInicio",
           c.fecha_fin AS "fechaFin",
           c.paciente_nombre AS "pacienteNombre",
           json_build_object(
             'id', e.id,
             'nombreCompleto', e.nombre_completo,
             'especialidad', e.especialidad
           ) AS especialista,
           json_build_object(
             'id', s.id,
             'codigo', s.codigo,
             'nombre', s.nombre
           ) AS servicio
         FROM citas c
         JOIN especialistas e
           ON e.consultorio_id = c.consultorio_id AND e.id = c.especialista_id
         JOIN servicios s
           ON s.consultorio_id = c.consultorio_id AND s.id = c.servicio_id
         WHERE lower(c.codigo) = lower($1)
            OR (${VECTOR_CITA} @@ plainto_tsquery('spanish', $1))
         ORDER BY CASE WHEN lower(c.codigo) = lower($1) THEN 0 ELSE 1 END,
                  c.fecha_inicio DESC
         LIMIT 50`,
        [termino],
      );
      return resultado.rows;
    });
  }
}
