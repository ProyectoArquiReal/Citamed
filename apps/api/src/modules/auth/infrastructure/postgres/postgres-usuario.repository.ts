import { Injectable } from '@nestjs/common';
import { ApplicationError } from '../../../../shared/application/application-error';
import { DatabaseService } from '../../../../shared/database/database.service';
import { Usuario } from '../../domain/entities/usuario';
import {
  DatosRegistroUsuario,
  UsuarioRepository,
} from '../../domain/repositories/usuario.repository';
import { CorreoElectronico } from '../../domain/value-objects/correo-electronico';
import { RolUsuario } from '../../domain/value-objects/rol-usuario';

interface UsuarioAutenticacionRow {
  id: string;
  consultorio_id: string;
  email: string;
  password_hash: string;
  nombre_completo: string;
  rol: string;
  mfa_habilitado: boolean;
  permisos?: string[] | null;
}

const DEFAULT_SINGLE_CLINIC_ID =
  process.env.DEFAULT_CONSULTORIO_ID ?? '01935a00-0000-7000-8000-000000000001';

@Injectable()
export class PostgresUsuarioRepository implements UsuarioRepository {
  constructor(private readonly db: DatabaseService) {}

  async buscarUsuariosActivosPorCorreo(email: CorreoElectronico): Promise<Usuario[]> {
    const result = await this.db.withAuthClient((client) =>
      client.query<UsuarioAutenticacionRow>(
        `SELECT id, consultorio_id, email, password_hash, nombre_completo, rol, mfa_habilitado,
                COALESCE(permisos, ARRAY[]::TEXT[]) AS permisos
         FROM usuarios
         WHERE LOWER(email) = LOWER($1) AND activo = TRUE
         ORDER BY id ASC
         LIMIT 2`,
        [email.value],
      ),
    );

    return result.rows.map(
      (row) =>
        new Usuario(
          row.id,
          row.consultorio_id,
          CorreoElectronico.from(row.email),
          row.password_hash,
          row.nombre_completo,
          RolUsuario.desdePersistencia(row.rol),
          row.mfa_habilitado,
          row.permisos ?? undefined,
        ),
    );
  }

  registrarAccesoSiConsultorioActivo(usuario: Usuario): Promise<boolean> {
    return this.db.withTenantTx(usuario.consultorioId, async (client) => {
      const consultorio = await client.query<{ activo: boolean }>(
        'SELECT activo FROM consultorio_config WHERE id = $1',
        [usuario.consultorioId],
      );
      if (!consultorio.rows[0]?.activo) {
        return false;
      }

      await client.query('UPDATE usuarios SET ultimo_acceso = NOW() WHERE id = $1', [
        usuario.id,
      ]);
      return true;
    });
  }

  /**
   * Registra una nueva cuenta en la clínica única configurada (instancia single-clinic).
   * Valida unicidad de correo dentro del consultorio bajo RLS.
   */
  async registrarUsuarioClinicaUnica(datos: DatosRegistroUsuario): Promise<Usuario> {
    const consultorioId = DEFAULT_SINGLE_CLINIC_ID;

    return this.db.withTenantTx(consultorioId, async (client) => {
      const existe = await client.query<{ id: string }>(
        'SELECT id FROM usuarios WHERE LOWER(email) = LOWER($1) LIMIT 1',
        [datos.email.value],
      );
      if (existe.rows[0]) {
        throw new ApplicationError(
          409,
          'EMAIL_ALREADY_EXISTS',
          'Ya existe una cuenta registrada con ese correo electrónico.',
        );
      }

      const insertado = await client.query<UsuarioAutenticacionRow>(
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
         RETURNING id, consultorio_id, email, password_hash, nombre_completo, rol, mfa_habilitado, permisos`,
        [
          consultorioId,
          datos.email.value,
          datos.hashContrasena,
          datos.nombreCompleto,
          datos.rol === 'RECEPCION' ? 'RECEPCIONISTA' : datos.rol,
          datos.permisos,
        ],
      );

      const row = insertado.rows[0];
      return new Usuario(
        row.id,
        row.consultorio_id,
        CorreoElectronico.from(row.email),
        row.password_hash,
        row.nombre_completo,
        RolUsuario.desdePersistencia(row.rol),
        row.mfa_habilitado,
        row.permisos ?? undefined,
      );
    });
  }
}
