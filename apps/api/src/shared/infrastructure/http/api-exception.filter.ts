import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
} from '@nestjs/common';
import { DomainError } from '../../domain/domain-error';
import { ApplicationError } from '../../application/application-error';
import {
  CodigoCitaInvalidoError,
  EstadoCitaDesconocidoError,
  FechaAgendaInvalidaError,
  FechaInicioInvalidaError,
  HorarioSolapadoError,
  TransicionEstadoInvalidaError,
} from '../../../modules/citas/domain/errors/cita.errors';
import { RolUsuarioDesconocidoError } from '../../../modules/auth/domain/errors/rol-usuario.errors';
import { ErrorDominioInventario } from '../../../modules/inventario/domain/errores-inventario';

interface ErrorHttp {
  status: number;
  body: Record<string, unknown>;
}

@Catch(ApplicationError, DomainError, ErrorDominioInventario)
export class ApiExceptionFilter implements ExceptionFilter {
  catch(
    error: ApplicationError | DomainError | ErrorDominioInventario,
    host: ArgumentsHost,
  ): void {
    let respuesta: ErrorHttp;
    if (error instanceof ApplicationError) {
      respuesta = {
        status: error.statusCode,
        body: { code: error.code, message: error.message, ...error.details },
      };
    } else if (error instanceof ErrorDominioInventario) {
      respuesta = {
        status: 409,
        body: { code: error.codigo, message: error.message, ...error.detalles },
      };
    } else {
      respuesta = this.traducirErrorDominio(error);
    }

    host
      .switchToHttp()
      .getResponse()
      .status(respuesta.status)
      .json(respuesta.body);
  }

  private traducirErrorDominio(error: DomainError): ErrorHttp {
    if (error instanceof FechaAgendaInvalidaError) {
      return {
        status: 400,
        body: { code: 'INVALID_DATE_FORMAT', message: error.message },
      };
    }
    if (error instanceof FechaInicioInvalidaError) {
      return {
        status: 400,
        body: { code: 'INVALID_START_DATE', message: error.message },
      };
    }
    if (error instanceof HorarioSolapadoError) {
      return {
        status: 409,
        body: {
          code: 'SCHEDULE_OVERLAP',
          message: error.message,
          ...(error.conflicto ? { conflicto: error.conflicto } : {}),
        },
      };
    }
    if (error instanceof TransicionEstadoInvalidaError) {
      return {
        status: 409,
        body: { code: 'INVALID_STATE_TRANSITION', message: error.message },
      };
    }
    if (
      error instanceof CodigoCitaInvalidoError ||
      error instanceof EstadoCitaDesconocidoError ||
      error instanceof RolUsuarioDesconocidoError
    ) {
      return {
        status: 500,
        body: {
          code: 'INTERNAL_SERVER_ERROR',
          message: 'Ocurrió un error interno.',
        },
      };
    }

    return {
      status: 500,
      body: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Ocurrió un error interno.',
      },
    };
  }
}
