import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { normalizarPermisos } from '../../../../shared/auth/permisos';
import { DatabaseService } from '../../../../shared/database/database.service';
import { RolUsuarioValor } from '../../../auth/domain/value-objects/rol-usuario';
import {
  ActualizarEspecialistaInput,
  ActualizarServicioInput,
  ActualizarUsuarioAdminInput,
  AdministracionRepository,
  CrearEspecialistaInput,
  CrearServicioInput,
  CrearUsuarioAdminInput,
  EspecialistaAdministrable,
  HorarioLaboralConfig,
  ServicioAdministrable,
  UsuarioAdministrable,
} from '../../domain/administracion.types';

interface UsuarioRow {
  id: string;
  email: string;
  nombreCompleto: string;
  rol: RolUsuarioValor;
  permisos: string[] | null;
  activo: boolean;
  ultimoAcceso: Date | string | null;
  createdAt: Date | string;
}

interface EspecialistaRow {
  id: string;
  registroProfesional: string;
  nombreCompleto: string;
  especialidad: string;
  sillonOCabina: string | null;
  horarioLaboral: HorarioLaboralConfig;
  activo: boolean;
}

interface ServicioRow {
  id: string;
  codigo: string;
  nombre: string;
  descripcion: string | null;
  tipo: 'VALORACION' | 'PROCEDIMIENTO';
  duracionMinutos: number;
  precioBase: number | string;
  requiereInsumos: boolean;
  activo: boolean;
}

function aRolDb(rol: RolUsuarioValor): string {
  return rol === 'RECEPCION' ? 'RECEPCIONISTA' : rol;
}

function desdeRolDb(rol: string): RolUsuarioValor {
  return (rol === 'RECEPCIONISTA' ? 'RECEPCION' : rol) as RolUsuarioValor;
}

function mapearUsuario(row: UsuarioRow): UsuarioAdministrable {
  const rolDominio = desdeRolDb(row.rol);
  return {
    id: row.id,
    email: row.email,
    nombreCompleto: row.nombreCompleto,
    rol: rolDominio,
    permisos: normalizarPermisos(row.permisos ?? undefined, rolDominio),
    activo: row.activo,
    ultimoAcceso: row.ultimoAcceso ? new Date(row.ultimoAcceso).toISOString() : null,
    createdAt: new Date(row.createdAt).toISOString(),
  };
}

function mapearServicio(row: ServicioRow): ServicioAdministrable {
  return {
    ...row,
    precioBase: Number(row.precioBase),
  };
}

@Injectable()
export class PostgresAdministracionRepository implements AdministracionRepository {
  constructor(private readonly db: DatabaseService) {}

  async listarUsuarios(consultorioId: string): Promise<UsuarioAdministrable[]> {
    return this.db.withTenantTx(consultorioId, async (client) => {
      const res = await client.query<UsuarioRow>(
        `SELECT
           id,
           email,
           nombre_completo AS "nombreCompleto",
           rol,
           COALESCE(permisos, ARRAY[]::TEXT[]) AS permisos,
           activo,
           ultimo_acceso AS "ultimoAcceso",
           created_at AS "createdAt"
         FROM usuarios
         ORDER BY activo DESC, nombre_completo ASC`,
      );
      return res.rows.map(mapearUsuario);
    });
  }

  async crearUsuario(
    consultorioId: string,
    datos: CrearUsuarioAdminInput,
  ): Promise<UsuarioAdministrable> {
    return this.db.withTenantTx(consultorioId, async (client) => {
      const dup = await client.query<{ id: string }>(
        'SELECT id FROM usuarios WHERE LOWER(email) = LOWER($1) LIMIT 1',
        [datos.email],
      );
      if (dup.rows[0]) {
        throw new ConflictException({
          code: 'EMAIL_ALREADY_EXISTS',
          message: 'Ya existe un usuario registrado con ese correo electrónico.',
        });
      }

      const res = await client.query<UsuarioRow>(
        `INSERT INTO usuarios (
           consultorio_id,
           email,
           password_hash,
           nombre_completo,
           rol,
           permisos,
           mfa_habilitado,
           activo
         ) VALUES ($1, $2, $3, $4, $5::rol_usuario, $6::text[], FALSE, TRUE)
         RETURNING
           id,
           email,
           nombre_completo AS "nombreCompleto",
           rol,
           permisos,
           activo,
           ultimo_acceso AS "ultimoAcceso",
           created_at AS "createdAt"`,
        [
          consultorioId,
          datos.email,
          datos.passwordHash,
          datos.nombreCompleto,
          aRolDb(datos.rol),
          datos.permisos,
        ],
      );
      return mapearUsuario(res.rows[0]);
    });
  }

  async actualizarUsuario(
    consultorioId: string,
    usuarioId: string,
    datos: ActualizarUsuarioAdminInput,
  ): Promise<UsuarioAdministrable> {
    return this.db.withTenantTx(consultorioId, async (client) => {
      const res = await client.query<UsuarioRow>(
        `UPDATE usuarios
         SET nombre_completo = COALESCE($2, nombre_completo),
             rol = COALESCE($3::rol_usuario, rol),
             permisos = COALESCE($4::text[], permisos),
             activo = COALESCE($5, activo),
             password_hash = COALESCE($6, password_hash)
         WHERE id = $1
         RETURNING
           id,
           email,
           nombre_completo AS "nombreCompleto",
           rol,
           permisos,
           activo,
           ultimo_acceso AS "ultimoAcceso",
           created_at AS "createdAt"`,
        [
          usuarioId,
          datos.nombreCompleto ?? null,
          datos.rol ? aRolDb(datos.rol) : null,
          datos.permisos ?? null,
          datos.activo ?? null,
          datos.passwordHash ?? null,
        ],
      );
      if (!res.rows[0]) {
        throw new NotFoundException({
          code: 'USER_NOT_FOUND',
          message: 'El usuario solicitado no existe en esta clínica.',
        });
      }
      return mapearUsuario(res.rows[0]);
    });
  }

  async desactivarUsuario(
    consultorioId: string,
    usuarioId: string,
  ): Promise<{ id: string }> {
    return this.db.withTenantTx(consultorioId, async (client) => {
      const res = await client.query<{ id: string }>(
        'UPDATE usuarios SET activo = FALSE WHERE id = $1 RETURNING id',
        [usuarioId],
      );
      if (!res.rows[0]) {
        throw new NotFoundException({
          code: 'USER_NOT_FOUND',
          message: 'El usuario solicitado no existe en esta clínica.',
        });
      }
      return res.rows[0];
    });
  }

  async listarEspecialistas(
    consultorioId: string,
  ): Promise<EspecialistaAdministrable[]> {
    return this.db.withTenantTx(consultorioId, async (client) => {
      const res = await client.query<EspecialistaRow>(
        `SELECT
           id,
           registro_profesional AS "registroProfesional",
           nombre_completo AS "nombreCompleto",
           especialidad,
           sillon_o_cabina AS "sillonOCabina",
           horario_laboral AS "horarioLaboral",
           activo
         FROM especialistas
         ORDER BY activo DESC, nombre_completo ASC`,
      );
      return res.rows;
    });
  }

  async crearEspecialista(
    consultorioId: string,
    datos: CrearEspecialistaInput,
  ): Promise<EspecialistaAdministrable> {
    return this.db.withTenantTx(consultorioId, async (client) => {
      const dup = await client.query<{ id: string }>(
        'SELECT id FROM especialistas WHERE LOWER(registro_profesional) = LOWER($1) LIMIT 1',
        [datos.registroProfesional],
      );
      if (dup.rows[0]) {
        throw new ConflictException({
          code: 'DUPLICATE_SPECIALIST_REGISTRY',
          message: `Ya existe un especialista con el registro ${datos.registroProfesional}.`,
        });
      }

      const res = await client.query<EspecialistaRow>(
        `INSERT INTO especialistas (
           consultorio_id,
           registro_profesional,
           nombre_completo,
           especialidad,
           sillon_o_cabina,
           horario_laboral,
           activo
         ) VALUES ($1, $2, $3, $4, $5, $6::jsonb, TRUE)
         RETURNING
           id,
           registro_profesional AS "registroProfesional",
           nombre_completo AS "nombreCompleto",
           especialidad,
           sillon_o_cabina AS "sillonOCabina",
           horario_laboral AS "horarioLaboral",
           activo`,
        [
          consultorioId,
          datos.registroProfesional,
          datos.nombreCompleto,
          datos.especialidad,
          datos.sillonOCabina,
          JSON.stringify(datos.horarioLaboral),
        ],
      );
      return res.rows[0];
    });
  }

  async actualizarEspecialista(
    consultorioId: string,
    especialistaId: string,
    datos: ActualizarEspecialistaInput,
  ): Promise<EspecialistaAdministrable> {
    return this.db.withTenantTx(consultorioId, async (client) => {
      const res = await client.query<EspecialistaRow>(
        `UPDATE especialistas
         SET registro_profesional = COALESCE($2, registro_profesional),
             nombre_completo = COALESCE($3, nombre_completo),
             especialidad = COALESCE($4, especialidad),
             sillon_o_cabina = COALESCE($5, sillon_o_cabina),
             horario_laboral = COALESCE($6::jsonb, horario_laboral),
             activo = COALESCE($7, activo)
         WHERE id = $1
         RETURNING
           id,
           registro_profesional AS "registroProfesional",
           nombre_completo AS "nombreCompleto",
           especialidad,
           sillon_o_cabina AS "sillonOCabina",
           horario_laboral AS "horarioLaboral",
           activo`,
        [
          especialistaId,
          datos.registroProfesional ?? null,
          datos.nombreCompleto ?? null,
          datos.especialidad ?? null,
          datos.sillonOCabina ?? null,
          datos.horarioLaboral ? JSON.stringify(datos.horarioLaboral) : null,
          datos.activo ?? null,
        ],
      );
      if (!res.rows[0]) {
        throw new NotFoundException({
          code: 'SPECIALIST_NOT_FOUND',
          message: 'El especialista solicitado no existe en esta clínica.',
        });
      }
      return res.rows[0];
    });
  }

  async desactivarEspecialista(
    consultorioId: string,
    especialistaId: string,
  ): Promise<{ id: string }> {
    return this.db.withTenantTx(consultorioId, async (client) => {
      const res = await client.query<{ id: string }>(
        'UPDATE especialistas SET activo = FALSE WHERE id = $1 RETURNING id',
        [especialistaId],
      );
      if (!res.rows[0]) {
        throw new NotFoundException({
          code: 'SPECIALIST_NOT_FOUND',
          message: 'El especialista solicitado no existe en esta clínica.',
        });
      }
      return res.rows[0];
    });
  }

  async listarServicios(consultorioId: string): Promise<ServicioAdministrable[]> {
    return this.db.withTenantTx(consultorioId, async (client) => {
      const res = await client.query<ServicioRow>(
        `SELECT
           id,
           codigo,
           nombre,
           descripcion,
           tipo,
           duracion_minutos AS "duracionMinutos",
           precio_base::FLOAT8 AS "precioBase",
           requiere_insumos AS "requiereInsumos",
           activo
         FROM servicios
         ORDER BY activo DESC, codigo ASC`,
      );
      return res.rows.map(mapearServicio);
    });
  }

  async crearServicio(
    consultorioId: string,
    datos: CrearServicioInput,
  ): Promise<ServicioAdministrable> {
    return this.db.withTenantTx(consultorioId, async (client) => {
      const dup = await client.query<{ id: string }>(
        'SELECT id FROM servicios WHERE LOWER(codigo) = LOWER($1) LIMIT 1',
        [datos.codigo],
      );
      if (dup.rows[0]) {
        throw new ConflictException({
          code: 'DUPLICATE_SERVICE_CODE',
          message: `Ya existe un servicio con el código ${datos.codigo}.`,
        });
      }

      const res = await client.query<ServicioRow>(
        `INSERT INTO servicios (
           consultorio_id,
           codigo,
           nombre,
           descripcion,
           tipo,
           duracion_minutos,
           precio_base,
           requiere_insumos,
           activo
         ) VALUES ($1, $2, $3, $4, $5::tipo_servicio, $6, $7, $8, TRUE)
         RETURNING
           id,
           codigo,
           nombre,
           descripcion,
           tipo,
           duracion_minutos AS "duracionMinutos",
           precio_base::FLOAT8 AS "precioBase",
           requiere_insumos AS "requiereInsumos",
           activo`,
        [
          consultorioId,
          datos.codigo,
          datos.nombre,
          datos.descripcion,
          datos.tipo,
          datos.duracionMinutos,
          datos.precioBase,
          datos.requiereInsumos,
        ],
      );
      return mapearServicio(res.rows[0]);
    });
  }

  async actualizarServicio(
    consultorioId: string,
    servicioId: string,
    datos: ActualizarServicioInput,
  ): Promise<ServicioAdministrable> {
    return this.db.withTenantTx(consultorioId, async (client) => {
      const res = await client.query<ServicioRow>(
        `UPDATE servicios
         SET nombre = COALESCE($2, nombre),
             descripcion = COALESCE($3, descripcion),
             tipo = COALESCE($4::tipo_servicio, tipo),
             duracion_minutos = COALESCE($5, duracion_minutos),
             precio_base = COALESCE($6::numeric, precio_base),
             requiere_insumos = COALESCE($7, requiere_insumos),
             activo = COALESCE($8, activo)
         WHERE id = $1
         RETURNING
           id,
           codigo,
           nombre,
           descripcion,
           tipo,
           duracion_minutos AS "duracionMinutos",
           precio_base::FLOAT8 AS "precioBase",
           requiere_insumos AS "requiereInsumos",
           activo`,
        [
          servicioId,
          datos.nombre ?? null,
          datos.descripcion ?? null,
          datos.tipo ?? null,
          datos.duracionMinutos ?? null,
          datos.precioBase ?? null,
          datos.requiereInsumos ?? null,
          datos.activo ?? null,
        ],
      );
      if (!res.rows[0]) {
        throw new NotFoundException({
          code: 'SERVICE_NOT_FOUND',
          message: 'El servicio solicitado no existe en esta clínica.',
        });
      }
      return mapearServicio(res.rows[0]);
    });
  }

  async desactivarServicio(
    consultorioId: string,
    servicioId: string,
  ): Promise<{ id: string }> {
    return this.db.withTenantTx(consultorioId, async (client) => {
      const res = await client.query<{ id: string }>(
        'UPDATE servicios SET activo = FALSE WHERE id = $1 RETURNING id',
        [servicioId],
      );
      if (!res.rows[0]) {
        throw new NotFoundException({
          code: 'SERVICE_NOT_FOUND',
          message: 'El servicio solicitado no existe en esta clínica.',
        });
      }
      return res.rows[0];
    });
  }
}
