import { describe, expect, it, vi } from 'vitest';
import { DatabaseService } from '../../../../shared/database/database.service';
import { CorreoElectronico } from '../../domain/value-objects/correo-electronico';
import { RolUsuario } from '../../domain/value-objects/rol-usuario';
import { PostgresUsuarioRepository } from './postgres-usuario.repository';

type RespuestaConsulta = { rows: Record<string, unknown>[] };

function crearRepositorio(respuestasAuth: RespuestaConsulta[] = [], respuestasTenant: RespuestaConsulta[] = []) {
  const queryAuth = vi.fn(async () => respuestasAuth.shift() ?? { rows: [] });
  const queryTenant = vi.fn(async () => respuestasTenant.shift() ?? { rows: [] });
  const authClient = { query: queryAuth };
  const tenantClient = { query: queryTenant };
  const db = {
    withAuthClient: vi.fn(async (operation: (client: typeof authClient) => unknown) =>
      operation(authClient),
    ),
    withTenantTx: vi.fn(
      async (_tenantId: string, operation: (client: typeof tenantClient) => unknown) =>
        operation(tenantClient),
    ),
  };
  return {
    repository: new PostgresUsuarioRepository(db as unknown as DatabaseService),
    db,
    queryAuth,
    queryTenant,
  };
}

const usuarioRow = {
  id: 'usuario-1',
  consultorio_id: 'consultorio-1',
  email: 'ana@clinica.ec',
  password_hash: 'argon-hash',
  nombre_completo: 'Ana Torres',
  rol: 'RECEPCIONISTA',
  mfa_habilitado: false,
  permisos: ['citas:agendar'],
};

describe('PostgresUsuarioRepository', () => {
  it('busca cuentas activas en el pool de autenticación y mapea permisos', async () => {
    const { repository, db, queryAuth } = crearRepositorio([{ rows: [usuarioRow] }]);

    const usuarios = await repository.buscarUsuariosActivosPorCorreo(
      CorreoElectronico.from('ANA@CLINICA.EC'),
    );

    expect(usuarios).toHaveLength(1);
    expect(usuarios[0]).toMatchObject({
      id: 'usuario-1',
      consultorioId: 'consultorio-1',
      nombreCompleto: 'Ana Torres',
      rol: { value: 'RECEPCION' },
      permisos: ['citas:agendar'],
    });
    expect(db.withAuthClient).toHaveBeenCalledOnce();
    expect(queryAuth.mock.calls[0][1]).toEqual(['ANA@CLINICA.EC']);
  });

  it('registra el último acceso solo si la clínica está activa', async () => {
    const usuario = {
      id: 'usuario-1',
      consultorioId: 'consultorio-1',
      correoElectronico: CorreoElectronico.from('ana@clinica.ec'),
      hashContrasena: 'argon-hash',
      nombreCompleto: 'Ana Torres',
      rol: RolUsuario.desdePersistencia('RECEPCIONISTA'),
      mfaHabilitado: false,
    };
    const activo = crearRepositorio([], [{ rows: [{ activo: true }] }, { rows: [] }]);

    await expect(
      activo.repository.registrarAccesoSiConsultorioActivo(usuario),
    ).resolves.toBe(true);
    expect(activo.db.withTenantTx).toHaveBeenCalledWith(
      'consultorio-1',
      expect.any(Function),
    );
    expect(activo.queryTenant).toHaveBeenCalledTimes(2);
    expect(activo.queryTenant.mock.calls[1][1]).toEqual(['usuario-1']);

    const inactivo = crearRepositorio([], [{ rows: [{ activo: false }] }]);
    await expect(
      inactivo.repository.registrarAccesoSiConsultorioActivo(usuario),
    ).resolves.toBe(false);
    expect(inactivo.queryTenant).toHaveBeenCalledOnce();
  });

  it('registra una cuenta en el tenant único y persiste RECEPCION como RECEPCIONISTA', async () => {
    const { repository, db, queryTenant } = crearRepositorio([], [
      { rows: [] },
      { rows: [usuarioRow] },
    ]);
    const datos = {
      email: CorreoElectronico.from('ana@clinica.ec'),
      hashContrasena: 'argon-hash',
      nombreCompleto: 'Ana Torres',
      rol: 'RECEPCION' as const,
      permisos: ['citas:agendar'] as never,
    };

    await expect(
      repository.registrarUsuarioClinicaUnica(datos),
    ).resolves.toMatchObject({
      id: 'usuario-1',
      rol: { value: 'RECEPCION' },
      permisos: ['citas:agendar'],
    });
    expect(db.withTenantTx).toHaveBeenCalledWith(
      process.env.DEFAULT_CONSULTORIO_ID ?? '01935a00-0000-7000-8000-000000000001',
      expect.any(Function),
    );
    expect(queryTenant.mock.calls[1][0]).toContain('INSERT INTO usuarios');
    expect(queryTenant.mock.calls[1][1]).toContain('RECEPCIONISTA');
  });

  it('rechaza registrar un correo que ya existe en la clínica', async () => {
    const { repository, queryTenant } = crearRepositorio([], [
      { rows: [{ id: 'usuario-existente' }] },
    ]);

    await expect(
      repository.registrarUsuarioClinicaUnica({
        email: CorreoElectronico.from('ana@clinica.ec'),
        hashContrasena: 'argon-hash',
        nombreCompleto: 'Ana Torres',
        rol: 'RECEPCION',
        permisos: ['citas:agendar'] as never,
      }),
    ).rejects.toMatchObject({ statusCode: 409, code: 'EMAIL_ALREADY_EXISTS' });
    expect(queryTenant).toHaveBeenCalledOnce();
  });
});
