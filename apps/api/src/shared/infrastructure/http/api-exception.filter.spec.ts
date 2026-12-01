import { ArgumentsHost } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { RolUsuarioDesconocidoError } from '../../../modules/auth/domain/errors/rol-usuario.errors';
import {
  CodigoCitaInvalidoError,
  FechaAgendaInvalidaError,
  FechaInicioInvalidaError,
  HorarioSolapadoError,
  TransicionEstadoInvalidaError,
} from '../../../modules/citas/domain/errors/cita.errors';
import { StockInsuficienteError } from '../../../modules/inventario/domain/errores-inventario';
import { ApplicationError } from '../../application/application-error';
import { DomainError } from '../../domain/domain-error';
import { ApiExceptionFilter } from './api-exception.filter';

// Prueba unitaria del filtro global HTTP: verifica la traducción consistente de errores
// de dominio, aplicación e inventario a códigos HTTP sin acoplar la capa Domain a NestJS.
function crearHostSimulado() {
  const json = vi.fn();
  const status = vi.fn(() => ({ json }));
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ status }),
    }),
  } as unknown as ArgumentsHost;
  return { host, status, json };
}

class ErrorDominioGenerico extends DomainError {
  constructor() {
    super('Error de dominio no mapeado');
  }
}

describe('ApiExceptionFilter', () => {
  const filter = new ApiExceptionFilter();

  it('traduce ApplicationError con statusCode, code, message y details', () => {
    const { host, status, json } = crearHostSimulado();
    filter.catch(new ApplicationError(404, 'CITA_NOT_FOUND', 'No existe', { citaId: '1' }), host);

    expect(status).toHaveBeenCalledWith(404);
    expect(json).toHaveBeenCalledWith({
      code: 'CITA_NOT_FOUND',
      message: 'No existe',
      citaId: '1',
    });
  });

  it('traduce ErrorDominioInventario a 409 Conflict con detalles de faltantes', () => {
    const { host, status, json } = crearHostSimulado();
    const faltante = {
      insumoId: 'ins-1',
      nombre: 'Resina',
      cantidadRequerida: 2,
      stockDisponibleReal: 1,
    };
    filter.catch(new StockInsuficienteError([faltante]), host);

    expect(status).toHaveBeenCalledWith(409);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'STOCK_INSUFICIENTE',
        faltantes: [faltante],
      }),
    );
  });

  it.each([
    [new FechaAgendaInvalidaError(), 400, 'INVALID_DATE_FORMAT'],
    [new FechaInicioInvalidaError(), 400, 'INVALID_START_DATE'],
    [
      new HorarioSolapadoError({
        citaId: 'c1',
        codigo: 'CITA-001',
        fechaInicio: new Date('2026-12-01T09:00:00Z'),
        fechaFin: new Date('2026-12-01T09:30:00Z'),
      }),
      409,
      'SCHEDULE_OVERLAP',
    ],
    [new TransicionEstadoInvalidaError('CANCELADA', 'RESERVADA'), 409, 'INVALID_STATE_TRANSITION'],
    [new CodigoCitaInvalidoError(), 500, 'INTERNAL_SERVER_ERROR'],
    [new RolUsuarioDesconocidoError('INVALIDO'), 500, 'INTERNAL_SERVER_ERROR'],
    [new ErrorDominioGenerico(), 500, 'INTERNAL_SERVER_ERROR'],
  ])('traduce %s al status HTTP esperado', (error, expectedStatus, expectedCode) => {
    const { host, status, json } = crearHostSimulado();
    filter.catch(error, host);

    expect(status).toHaveBeenCalledWith(expectedStatus);
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ code: expectedCode }));
  });
});
