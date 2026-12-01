import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../../../../shared/database/database.service';
import { Usuario } from '../../domain/entities/usuario';
import { UsuarioRepository } from '../../domain/repositories/usuario.repository';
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
}

@Injectable()
export class PostgresUsuarioRepository implements UsuarioRepository {
  constructor(private readonly db: DatabaseService) {}

  async buscarUsuariosActivosPorCorreo(email: CorreoElectronico): Promise<Usuario[]> {
    const result = await this.db.withAuthClient((client) =>
      client.query<UsuarioAutenticacionRow>(
        `SELECT id, consultorio_id, email, password_hash, nombre_completo, rol, mfa_habilitado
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
}
