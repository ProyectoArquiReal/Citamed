import { describe, expect, it, vi } from 'vitest';
import { DatabaseService } from '../../../../shared/database/database.service';
import { PostgresAdministracionRepository } from './postgres-administracion.repository';

type RespuestaConsulta = { rows: Record<string, unknown>[] };

function crearRepositorio(respuestas: RespuestaConsulta[]) {
  const query = vi.fn(async () => respuestas.shift() ?? { rows: [] });
  const client = { query };
  const db = {
    withTenantTx: vi.fn(
      async (_tenantId: string, operation: (tx: typeof client) => unknown) =>
        operation(client),
    ),
  };
  return {
    repository: new PostgresAdministracionRepository(db as unknown as DatabaseService),
    query,
    db,
  };
}

const usuarioRow = {
  id: 'usuario-1',
  email: 'ana@clinica.ec',
  nombreCompleto: 'Ana Torres',
  rol: 'RECEPCIONISTA',
  permisos: null,
  activo: true,
  ultimoAcceso: null,
  createdAt: '2026-01-01T00:00:00.000Z',
};

const especialistaRow = {
  id: 'especialista-1',
  registroProfesional: 'MSP-001',
  nombreCompleto: 'Dra. Ana Torres',
  especialidad: 'Odontología',
  sillonOCabina: null,
  horarioLaboral: { dias: [1, 2, 3], inicio: '08:00', fin: '16:00' },
  activo: true,
};

const servicioRow = {
  id: 'servicio-1',
  codigo: 'PRO-001',
  nombre: 'Profilaxis',
  descripcion: null,
  tipo: 'PROCEDIMIENTO',
  duracionMinutos: 45,
  precioBase: '35.00',
  requiereInsumos: true,
  activo: true,
};

describe('PostgresAdministracionRepository — horario de especialista', () => {
  it('actualiza el horario dentro de la transacción tenant-scoped', async () => {
    const consultorioId = '01935a00-0000-7000-8000-000000000001';
    const especialistaId = '01935a00-0000-7000-8000-000000000021';
    const horarioLaboral = { dias: [1, 3, 5], inicio: '08:30', fin: '16:30' };
    const row = {
      id: especialistaId,
      registroProfesional: 'MSP-OD-10482',
      nombreCompleto: 'Dra. Camila Morales',
      especialidad: 'Endodoncia',
      sillonOCabina: 'Sillón 1',
      horarioLaboral,
      activo: true,
    };
    const client = {
      query: vi.fn().mockResolvedValue({ rows: [row] }),
    };
    const db = {
      withTenantTx: vi.fn(
        async (_tenantId: string, operation: (tx: typeof client) => unknown) =>
          operation(client),
      ),
    } as unknown as DatabaseService;
    const repository = new PostgresAdministracionRepository(db);

    await expect(
      repository.actualizarEspecialista(consultorioId, especialistaId, {
        horarioLaboral,
      }),
    ).resolves.toEqual(row);

    expect(db.withTenantTx).toHaveBeenCalledWith(
      consultorioId,
      expect.any(Function),
    );
    expect(client.query).toHaveBeenCalledWith(
      expect.stringContaining('horario_laboral = COALESCE($6::jsonb, horario_laboral)'),
      [especialistaId, null, null, null, null, JSON.stringify(horarioLaboral), null],
    );
  });

  it('lista usuarios traduciendo roles, permisos y fechas al contrato de aplicación', async () => {
    const { repository, db } = crearRepositorio([
      {
        rows: [
          usuarioRow,
          {
            ...usuarioRow,
            id: 'usuario-2',
            permisos: ['citas:agendar'],
            ultimoAcceso: '2026-02-01T12:00:00.000Z',
          },
        ],
      },
    ]);

    await expect(repository.listarUsuarios('consultorio-1')).resolves.toMatchObject([
      {
        id: 'usuario-1',
        rol: 'RECEPCION',
        ultimoAcceso: null,
        permisos: expect.arrayContaining(['horarios:gestionar']),
      },
      {
        id: 'usuario-2',
        rol: 'RECEPCION',
        ultimoAcceso: '2026-02-01T12:00:00.000Z',
        permisos: ['citas:agendar'],
      },
    ]);
    expect(db.withTenantTx).toHaveBeenCalledWith('consultorio-1', expect.any(Function));
  });

  it('crea usuarios y almacena el rol RECEPCION con su valor persistido', async () => {
    const { repository, query } = crearRepositorio([
      { rows: [] },
      { rows: [usuarioRow] },
    ]);
    const datos = {
      email: 'ana@clinica.ec',
      passwordHash: 'argon-hash',
      nombreCompleto: 'Ana Torres',
      rol: 'RECEPCION' as const,
      permisos: ['agenda:ver'] as never,
    };

    await expect(repository.crearUsuario('consultorio-1', datos)).resolves.toMatchObject({
      id: 'usuario-1',
      rol: 'RECEPCION',
    });
    expect(query.mock.calls[1][0]).toContain('INSERT INTO usuarios');
    expect(query.mock.calls[1][1]).toContain('RECEPCIONISTA');
  });

  it('rechaza correos repetidos al crear usuarios', async () => {
    const { repository, query } = crearRepositorio([{ rows: [{ id: 'existente' }] }]);
    await expect(
      repository.crearUsuario('consultorio-1', {
        email: 'ana@clinica.ec',
        passwordHash: 'argon-hash',
        nombreCompleto: 'Ana Torres',
        rol: 'RECEPCION',
        permisos: [],
      }),
    ).rejects.toMatchObject({ response: { code: 'EMAIL_ALREADY_EXISTS' } });
    expect(query).toHaveBeenCalledOnce();
  });

  it('actualiza y desactiva usuarios, y comunica cuando no existen', async () => {
    const { repository, query } = crearRepositorio([
      { rows: [usuarioRow] },
      { rows: [] },
      { rows: [{ id: 'usuario-1' }] },
      { rows: [] },
    ]);
    await expect(
      repository.actualizarUsuario('consultorio-1', 'usuario-1', {
        nombreCompleto: 'Ana Torres',
        rol: 'RECEPCION',
        permisos: ['agenda:ver'] as never,
        activo: false,
        passwordHash: 'nuevo-hash',
      }),
    ).resolves.toMatchObject({ id: 'usuario-1', rol: 'RECEPCION' });
    expect(query.mock.calls[0][0]).toContain('password_hash = COALESCE($6, password_hash)');
    expect(query.mock.calls[0][1]).toEqual([
      'usuario-1',
      'Ana Torres',
      'RECEPCIONISTA',
      ['agenda:ver'],
      false,
      'nuevo-hash',
    ]);
    await expect(
      repository.actualizarUsuario('consultorio-1', 'ausente', {}),
    ).rejects.toMatchObject({ response: { code: 'USER_NOT_FOUND' } });
    await expect(
      repository.desactivarUsuario('consultorio-1', 'usuario-1'),
    ).resolves.toEqual({ id: 'usuario-1' });
    await expect(
      repository.desactivarUsuario('consultorio-1', 'ausente'),
    ).rejects.toMatchObject({ response: { code: 'USER_NOT_FOUND' } });
    expect(query).toHaveBeenCalledTimes(4);
  });

  it('lista especialistas dentro del tenant', async () => {
    const { repository } = crearRepositorio([{ rows: [especialistaRow] }]);
    await expect(repository.listarEspecialistas('consultorio-1')).resolves.toEqual([
      especialistaRow,
    ]);
  });

  it('crea especialistas y rechaza registros profesionales duplicados', async () => {
    const { repository, query } = crearRepositorio([
      { rows: [] },
      { rows: [especialistaRow] },
    ]);
    const datos = {
      registroProfesional: 'MSP-001',
      nombreCompleto: 'Dra. Ana Torres',
      especialidad: 'Odontología',
      sillonOCabina: null,
      horarioLaboral: especialistaRow.horarioLaboral,
    };

    await expect(
      repository.crearEspecialista('consultorio-1', datos),
    ).resolves.toEqual(especialistaRow);
    expect(query.mock.calls[1][0]).toContain('INSERT INTO especialistas');
    expect(query.mock.calls[1][1]?.[5]).toBe(JSON.stringify(datos.horarioLaboral));

    const duplicado = crearRepositorio([{ rows: [{ id: 'existente' }] }]);
    await expect(
      duplicado.repository.crearEspecialista('consultorio-1', datos),
    ).rejects.toMatchObject({ response: { code: 'DUPLICATE_SPECIALIST_REGISTRY' } });
  });

  it('reporta especialistas inexistentes al actualizar o desactivar', async () => {
    const { repository, query } = crearRepositorio([
      { rows: [] },
      { rows: [{ id: 'especialista-1' }] },
      { rows: [] },
    ]);
    await expect(
      repository.actualizarEspecialista('consultorio-1', 'ausente', {}),
    ).rejects.toMatchObject({ response: { code: 'SPECIALIST_NOT_FOUND' } });
    await expect(
      repository.desactivarEspecialista('consultorio-1', 'especialista-1'),
    ).resolves.toEqual({ id: 'especialista-1' });
    await expect(
      repository.desactivarEspecialista('consultorio-1', 'ausente'),
    ).rejects.toMatchObject({ response: { code: 'SPECIALIST_NOT_FOUND' } });
    expect(query).toHaveBeenCalledTimes(3);
  });

  it('lista servicios y convierte precio a número', async () => {
    const { repository } = crearRepositorio([{ rows: [servicioRow] }]);
    await expect(repository.listarServicios('consultorio-1')).resolves.toEqual([
      { ...servicioRow, precioBase: 35 },
    ]);
  });

  it('crea servicios, convierte su precio y rechaza códigos repetidos', async () => {
    const { repository, query } = crearRepositorio([
      { rows: [] },
      { rows: [servicioRow] },
    ]);
    const datos = {
      codigo: 'PRO-001',
      nombre: 'Profilaxis',
      descripcion: null,
      tipo: 'PROCEDIMIENTO' as const,
      duracionMinutos: 45,
      precioBase: 35,
      requiereInsumos: true,
    };
    await expect(repository.crearServicio('consultorio-1', datos)).resolves.toMatchObject({
      id: 'servicio-1',
      precioBase: 35,
    });
    expect(query.mock.calls[1][0]).toContain('INSERT INTO servicios');

    const duplicado = crearRepositorio([{ rows: [{ id: 'existente' }] }]);
    await expect(
      duplicado.repository.crearServicio('consultorio-1', datos),
    ).rejects.toMatchObject({ response: { code: 'DUPLICATE_SERVICE_CODE' } });
  });

  it('actualiza o desactiva servicios y devuelve error cuando faltan', async () => {
    const { repository, query } = crearRepositorio([
      { rows: [servicioRow] },
      { rows: [] },
      { rows: [{ id: 'servicio-1' }] },
      { rows: [] },
    ]);
    await expect(
      repository.actualizarServicio('consultorio-1', 'servicio-1', {
        precioBase: 40,
        activo: false,
      }),
    ).resolves.toMatchObject({ id: 'servicio-1', precioBase: 35 });
    await expect(
      repository.actualizarServicio('consultorio-1', 'ausente', {}),
    ).rejects.toMatchObject({ response: { code: 'SERVICE_NOT_FOUND' } });
    await expect(
      repository.desactivarServicio('consultorio-1', 'servicio-1'),
    ).resolves.toEqual({ id: 'servicio-1' });
    await expect(
      repository.desactivarServicio('consultorio-1', 'ausente'),
    ).rejects.toMatchObject({ response: { code: 'SERVICE_NOT_FOUND' } });
    expect(query).toHaveBeenCalledTimes(4);
  });
});
