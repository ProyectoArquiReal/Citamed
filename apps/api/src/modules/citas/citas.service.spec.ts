import { describe, expect, it, vi } from 'vitest';
import { ApplicationError } from '../../shared/application/application-error';
import { DatabaseService } from '../../shared/database/database.service';
import { GestionarStockCitaUseCase } from '../inventario/application/gestionar-stock-cita.use-case';
import { StockInsuficienteError } from '../inventario/domain/errores-inventario';
import { CambiarEstadoCitaUseCase } from './application/use-cases/cambiar-estado-cita.use-case';
import { ListarCitasPorFechaUseCase } from './application/use-cases/listar-citas-por-fecha.use-case';
import { ReservarCitaUseCase } from './application/use-cases/reservar-cita.use-case';
import {
  FechaAgendaInvalidaError,
  TransicionEstadoInvalidaError,
} from './domain/errors/cita.errors';
import { FechaAgenda } from './domain/value-objects/fecha-agenda';
import { PostgresCitaRepository } from './infrastructure/postgres/postgres-cita.repository';

type RespuestaConsulta = { rows: Record<string, unknown>[]; rowCount: number | null };

function crearCasosDeUso(
  respuestas: Array<RespuestaConsulta | Error>,
  stock = {
    reservar: vi.fn().mockResolvedValue(undefined),
    completar: vi.fn().mockResolvedValue(undefined),
    liberar: vi.fn().mockResolvedValue(undefined),
  },
) {
  const query = vi.fn(async () => {
    const respuesta = respuestas.shift() ?? { rows: [], rowCount: 0 };
    if (respuesta instanceof Error) throw respuesta;
    return respuesta;
  });
  const cliente = { query };
  const db = {
    withTenantTx: vi.fn(async (_consultorioId: string, ejecutar: (client: typeof cliente) => unknown) =>
      ejecutar(cliente)),
  };
  const repository = new PostgresCitaRepository(
    db as unknown as DatabaseService,
    stock as unknown as GestionarStockCitaUseCase,
  );
  return {
    listar: new ListarCitasPorFechaUseCase(repository),
    reservar: new ReservarCitaUseCase(repository),
    cambiarEstado: new CambiarEstadoCitaUseCase(repository),
    repository,
    db,
    stock,
    query,
  };
}

const dtoCita = {
  especialistaId: 'especialista-1',
  servicioId: 'servicio-1',
  pacienteNombre: 'Ana Pérez',
  fechaInicio: '2099-05-05T09:00:00-05:00',
};

const especialistaDemo = {
  id: 'especialista-1',
  activo: true,
  nombreCompleto: 'Dra. Camila Morales',
  horarioLaboral: { dias: [1, 2, 3, 4, 5], inicio: '08:30', fin: '17:30' },
  zonaHoraria: 'America/Guayaquil',
  horarioAtencion: {
    lunes_a_viernes: { inicio: '08:30', fin: '18:30' },
    sabado: { inicio: '09:00', fin: '13:00' },
  },
};

const servicioDemo = {
  id: 'servicio-1',
  nombre: 'Endodoncia',
  duracionMinutos: 45,
  activo: true,
  tipo: 'PROCEDIMIENTO',
};

const citaInsertada = {
  id: 'cita-1',
  codigo: 'CITA-001',
  estado: 'RESERVADA',
  fechaInicio: dtoCita.fechaInicio,
  fechaFin: '2099-05-05T14:45:00.000Z',
  pacienteNombre: 'Ana Pérez',
};

const citaCompleta = {
  ...citaInsertada,
  servicio: { id: 'servicio-1', nombre: 'Endodoncia', tipo: 'PROCEDIMIENTO' },
  especialista: { id: 'especialista-1', nombreCompleto: 'Dra. Camila Morales' },
};

function consulta(...rows: Record<string, unknown>[]): RespuestaConsulta {
  return { rows, rowCount: rows.length };
}

function respuestasCrearCita(tipo = 'PROCEDIMIENTO', duracionMinutos = 45) {
  return [
    consulta(especialistaDemo),
    consulta({ ...servicioDemo, tipo, duracionMinutos }),
    consulta(),
    consulta(citaInsertada),
  ];
}

describe('Casos de uso de Citas (DDD + Inventario)', () => {
  it('valida fechas y lista citas dentro del contexto del consultorio', async () => {
    const casos = crearCasosDeUso([consulta({ id: 'cita-1' })]);
    await expect(casos.listar.execute('consultorio-1')).rejects.toMatchObject({
      statusCode: 400,
      code: 'INVALID_DATE_FORMAT',
      message:
        'El parámetro fecha (?fecha=YYYY-MM-DD) es obligatorio y debe contener una fecha válida.',
    });
    await expect(
      casos.listar.execute('consultorio-1', '2026-13-40'),
    ).rejects.toBeInstanceOf(FechaAgendaInvalidaError);

    const correcto = crearCasosDeUso([consulta({ id: 'cita-1' })]);
    await expect(
      correcto.listar.execute('consultorio-1', '2026-12-01'),
    ).resolves.toEqual([{ id: 'cita-1' }]);
  });

  it('construye la consulta inclusiva del rango con filtros opcionales', async () => {
    const casos = crearCasosDeUso([consulta({ id: 'cita-1' })]);
    const filtros = {
      desde: FechaAgenda.from('2026-12-01'),
      hasta: FechaAgenda.from('2026-12-07'),
      especialistaId: 'especialista-1',
      servicioId: 'servicio-1',
      estado: 'RESERVADA' as const,
      busqueda: 'Ana',
    };

    await expect(
      casos.repository.listarPorRango('consultorio-1', filtros),
    ).resolves.toEqual([{ id: 'cita-1' }]);
    const [sql, parametros] = casos.query.mock.calls[0];
    expect(casos.db.withTenantTx).toHaveBeenCalledWith(
      'consultorio-1',
      expect.any(Function),
    );
    expect(sql).toContain("($2::date + INTERVAL '1 day')");
    expect(sql).toContain('c.especialista_id = $3');
    expect(sql).toContain('c.servicio_id = $4');
    expect(sql).toContain('c.estado = $5::estado_cita');
    expect(sql).toContain('c.paciente_nombre ILIKE $6');
    expect(parametros).toEqual([
      '2026-12-01',
      '2026-12-07',
      'especialista-1',
      'servicio-1',
      'RESERVADA',
      '%Ana%',
    ]);

    const sinFiltros = crearCasosDeUso([consulta({ id: 'cita-2' })]);
    await sinFiltros.repository.listarPorRango('consultorio-1', {
      desde: FechaAgenda.from('2026-12-01'),
      hasta: FechaAgenda.from('2026-12-01'),
    });
    expect(sinFiltros.query.mock.calls[0][1]).toEqual(['2026-12-01', '2026-12-01']);
  });

  it('reserva stock en la misma transacción al crear una cita PROCEDIMIENTO', async () => {
    const casos = crearCasosDeUso(respuestasCrearCita());

    await expect(
      casos.reservar.execute('consultorio-1', 'usuario-1', dtoCita),
    ).resolves.toEqual(citaCompleta);
    expect(casos.stock.reservar).toHaveBeenCalledWith(
      expect.anything(),
      'consultorio-1',
      'cita-1',
      'servicio-1',
    );
    expect(casos.query.mock.calls[1][0]).toContain('FOR SHARE');
  });

  it('no consulta stock al crear una cita de VALORACION', async () => {
    const casos = crearCasosDeUso(respuestasCrearCita('VALORACION', 30));
    await casos.reservar.execute('consultorio-1', 'usuario-1', dtoCita);
    expect(casos.stock.reservar).not.toHaveBeenCalled();
  });

  it('devuelve servicio y especialista completos en la respuesta de creación', async () => {
    const casos = crearCasosDeUso(respuestasCrearCita('VALORACION', 30));
    await expect(
      casos.reservar.execute('consultorio-1', 'usuario-1', dtoCita),
    ).resolves.toMatchObject({
      servicio: { id: 'servicio-1', nombre: 'Endodoncia', tipo: 'VALORACION' },
      especialista: { id: 'especialista-1', nombreCompleto: 'Dra. Camila Morales' },
    });
  });

  it.each([
    ['una fecha pasada', '2020-05-05T09:00:00-05:00', 'APPOINTMENT_IN_PAST'],
    ['un domingo', '2099-05-10T09:00:00-05:00', 'SUNDAY_APPOINTMENT_NOT_ALLOWED'],
    ['una hora de madrugada', '2099-05-05T03:00:00-05:00', 'OUTSIDE_BUSINESS_HOURS'],
    ['una hora fuera del horario del especialista', '2099-05-05T17:00:00-05:00', 'OUTSIDE_SPECIALIST_HOURS'],
  ])('rechaza reservar %s', async (_caso, fechaInicio, codigo) => {
    const casos = crearCasosDeUso(respuestasCrearCita());
    const error = await casos.reservar
      .execute('consultorio-1', 'usuario-1', { ...dtoCita, fechaInicio })
      .catch((value: unknown) => value);

    expect(error).toBeInstanceOf(ApplicationError);
    expect(error).toMatchObject({ statusCode: 400, code: codigo });
    expect(casos.query).toHaveBeenCalledTimes(2);
  });

  it('propaga StockInsuficienteError y revierte la transacción si no hay stock suficiente', async () => {
    const faltante = {
      insumoId: 'insumo-1',
      nombre: 'Anestesia',
      cantidadRequerida: 2,
      stockDisponibleReal: 1,
    };
    const stock = {
      reservar: vi.fn().mockRejectedValue(new StockInsuficienteError([faltante])),
      completar: vi.fn(),
      liberar: vi.fn(),
    };
    const casos = crearCasosDeUso(respuestasCrearCita(), stock);

    await expect(
      casos.reservar.execute('consultorio-1', 'usuario-1', dtoCita),
    ).rejects.toBeInstanceOf(StockInsuficienteError);
  });

  it('consume unidades al completar una cita reservada de procedimiento', async () => {
    const casos = crearCasosDeUso([
      consulta({
        id: 'cita-1',
        codigo: 'CITA-001',
        estado: 'RESERVADA',
        servicioId: 'servicio-1',
        tipoServicio: 'PROCEDIMIENTO',
      }),
      consulta({ id: 'cita-1', estado: 'COMPLETADA' }),
    ]);
    await casos.cambiarEstado.execute('consultorio-1', 'cita-1', {
      estado: 'COMPLETADA',
    });
    expect(casos.stock.completar).toHaveBeenCalledWith(
      expect.anything(),
      'consultorio-1',
      'cita-1',
    );
  });

  it('libera stock al cancelar y no duplica la reserva al repetir RESERVADA', async () => {
    const cancelacion = crearCasosDeUso([
      consulta({
        id: 'cita-1',
        codigo: 'CITA-001',
        estado: 'RESERVADA',
        servicioId: 'servicio-1',
        tipoServicio: 'PROCEDIMIENTO',
      }),
      consulta({ id: 'cita-1', estado: 'CANCELADA' }),
    ]);
    await cancelacion.cambiarEstado.execute('consultorio-1', 'cita-1', {
      estado: 'CANCELADA',
    });
    expect(cancelacion.stock.liberar).toHaveBeenCalledOnce();

    const reserva = crearCasosDeUso([
      consulta({
        id: 'cita-1',
        codigo: 'CITA-001',
        estado: 'RESERVADA',
        servicioId: 'servicio-1',
        tipoServicio: 'PROCEDIMIENTO',
      }),
      consulta({ id: 'cita-1', estado: 'RESERVADA' }),
    ]);
    await reserva.cambiarEstado.execute('consultorio-1', 'cita-1', {
      estado: 'RESERVADA',
    });
    expect(reserva.stock.reservar).toHaveBeenCalledOnce();
  });

  it('rechaza completar procedimientos no reservados y cambios desde estados terminales', async () => {
    const sinReserva = crearCasosDeUso([
      consulta({
        id: 'cita-1',
        codigo: 'CITA-001',
        estado: 'REQUIERE_REPOSICION',
        servicioId: 'servicio-1',
        tipoServicio: 'PROCEDIMIENTO',
      }),
    ]);
    await expect(
      sinReserva.cambiarEstado.execute('consultorio-1', 'cita-1', {
        estado: 'COMPLETADA',
      }),
    ).rejects.toMatchObject({ statusCode: 409, code: 'PROCEDIMIENTO_NO_RESERVADO' });

    const terminal = crearCasosDeUso([
      consulta({
        id: 'cita-1',
        codigo: 'CITA-001',
        estado: 'CANCELADA',
        servicioId: 'servicio-1',
        tipoServicio: 'PROCEDIMIENTO',
      }),
    ]);
    await expect(
      terminal.cambiarEstado.execute('consultorio-1', 'cita-1', {
        estado: 'RESERVADA',
      }),
    ).rejects.toBeInstanceOf(TransicionEstadoInvalidaError);
  });
});
