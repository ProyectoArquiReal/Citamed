import { BadRequestException, ConflictException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { DatabaseService } from '../../shared/database/database.service';
import { GestionarStockCitaUseCase } from '../inventario/application/gestionar-stock-cita.use-case';
import { StockInsuficienteError } from '../inventario/domain/errores-inventario';
import { CreateCitaDto } from './dto/create-cita.dto';
import { UpdateEstadoCitaDto } from './dto/update-estado-cita.dto';
import { CitasService } from './citas.service';

type RespuestaConsulta = { rows: Record<string, unknown>[]; rowCount: number | null };

function crearServicio(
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
  return {
    service: new CitasService(
      db as unknown as DatabaseService,
      stock as unknown as GestionarStockCitaUseCase,
    ),
    stock,
    query,
  };
}

const citaCreada = {
  id: 'cita-1',
  codigo: 'CITA-001',
  estado: 'RESERVADA',
};

const dtoCita = {
  especialistaId: 'especialista-1',
  servicioId: 'servicio-1',
  pacienteNombre: 'Ana Pérez',
  fechaInicio: '2026-12-01T09:00:00-05:00',
} as CreateCitaDto;

function consulta(...rows: Record<string, unknown>[]): RespuestaConsulta {
  return { rows, rowCount: rows.length };
}

describe('CitasService con inventario', () => {
  it('valida fechas y lista citas dentro del contexto del consultorio', async () => {
    const servicio = crearServicio([consulta({ id: 'cita-1' })]);
    await expect(
      servicio.service.listarPorFecha('consultorio-1', '2026-13-40'),
    ).rejects.toBeInstanceOf(BadRequestException);

    const correcto = crearServicio([consulta({ id: 'cita-1' })]);
    await expect(
      correcto.service.listarPorFecha('consultorio-1', '2026-12-01'),
    ).resolves.toEqual([{ id: 'cita-1' }]);
  });

  it('reserva stock en la misma transacción al crear una cita PROCEDIMIENTO', async () => {
    const servicio = crearServicio([
      consulta({ id: 'especialista-1', activo: true }),
      consulta({ id: 'servicio-1', duracion_minutos: 45, activo: true, tipo: 'PROCEDIMIENTO' }),
      consulta(),
      consulta(citaCreada),
    ]);

    await expect(
      servicio.service.crearCita('consultorio-1', 'usuario-1', dtoCita),
    ).resolves.toEqual(citaCreada);
    expect(servicio.stock.reservar).toHaveBeenCalledWith(
      expect.anything(),
      'consultorio-1',
      'cita-1',
      'servicio-1',
    );
    expect(servicio.query.mock.calls[1][0]).toContain('FOR SHARE');
  });

  it('no consulta stock al crear una cita de VALORACION', async () => {
    const servicio = crearServicio([
      consulta({ id: 'especialista-1', activo: true }),
      consulta({ id: 'servicio-1', duracion_minutos: 30, activo: true, tipo: 'VALORACION' }),
      consulta(),
      consulta(citaCreada),
    ]);
    await servicio.service.crearCita('consultorio-1', 'usuario-1', dtoCita);
    expect(servicio.stock.reservar).not.toHaveBeenCalled();
  });

  it('devuelve 409 y revierte la cita si no hay stock suficiente', async () => {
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
    const servicio = crearServicio([
      consulta({ id: 'especialista-1', activo: true }),
      consulta({ id: 'servicio-1', duracion_minutos: 45, activo: true, tipo: 'PROCEDIMIENTO' }),
      consulta(),
      consulta(citaCreada),
    ], stock);

    const error = await servicio.service
      .crearCita('consultorio-1', 'usuario-1', dtoCita)
      .catch((value: unknown) => value);
    expect(error).toBeInstanceOf(ConflictException);
    expect((error as ConflictException).getStatus()).toBe(409);
    expect((error as ConflictException).getResponse()).toMatchObject({
      code: 'STOCK_INSUFICIENTE',
      faltantes: [faltante],
    });
  });

  it('consume unidades al completar una cita reservada de procedimiento', async () => {
    const servicio = crearServicio([
      consulta({
        id: 'cita-1',
        codigo: 'CITA-001',
        estado: 'RESERVADA',
        servicioId: 'servicio-1',
        tipoServicio: 'PROCEDIMIENTO',
      }),
      consulta({ id: 'cita-1', estado: 'COMPLETADA' }),
    ]);
    await servicio.service.actualizarEstado('consultorio-1', 'cita-1', {
      estado: 'COMPLETADA',
    } as UpdateEstadoCitaDto);
    expect(servicio.stock.completar).toHaveBeenCalledWith(
      expect.anything(),
      'consultorio-1',
      'cita-1',
    );
  });

  it('libera stock al cancelar y no duplica la reserva al repetir RESERVADA', async () => {
    const cancelacion = crearServicio([
      consulta({
        id: 'cita-1',
        codigo: 'CITA-001',
        estado: 'RESERVADA',
        servicioId: 'servicio-1',
        tipoServicio: 'PROCEDIMIENTO',
      }),
      consulta({ id: 'cita-1', estado: 'CANCELADA' }),
    ]);
    await cancelacion.service.actualizarEstado('consultorio-1', 'cita-1', {
      estado: 'CANCELADA',
    } as UpdateEstadoCitaDto);
    expect(cancelacion.stock.liberar).toHaveBeenCalledOnce();

    const reserva = crearServicio([
      consulta({
        id: 'cita-1',
        codigo: 'CITA-001',
        estado: 'RESERVADA',
        servicioId: 'servicio-1',
        tipoServicio: 'PROCEDIMIENTO',
      }),
      consulta({ id: 'cita-1', estado: 'RESERVADA' }),
    ]);
    await reserva.service.actualizarEstado('consultorio-1', 'cita-1', {
      estado: 'RESERVADA',
    } as UpdateEstadoCitaDto);
    expect(reserva.stock.reservar).toHaveBeenCalledOnce();
  });

  it('rechaza completar procedimientos no reservados y cambios desde estados terminales', async () => {
    const sinReserva = crearServicio([
      consulta({
        id: 'cita-1',
        codigo: 'CITA-001',
        estado: 'REQUIERE_REPOSICION',
        servicioId: 'servicio-1',
        tipoServicio: 'PROCEDIMIENTO',
      }),
    ]);
    await expect(
      sinReserva.service.actualizarEstado('consultorio-1', 'cita-1', {
        estado: 'COMPLETADA',
      } as UpdateEstadoCitaDto),
    ).rejects.toMatchObject({ status: 409 });

    const terminal = crearServicio([
      consulta({
        id: 'cita-1',
        codigo: 'CITA-001',
        estado: 'CANCELADA',
        servicioId: 'servicio-1',
        tipoServicio: 'PROCEDIMIENTO',
      }),
    ]);
    await expect(
      terminal.service.actualizarEstado('consultorio-1', 'cita-1', {
        estado: 'RESERVADA',
      } as UpdateEstadoCitaDto),
    ).rejects.toMatchObject({ status: 409 });
  });
});
