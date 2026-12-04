import { DomainError } from '../../../../shared/domain/domain-error';

export class FechaAgendaInvalidaError extends DomainError {
  constructor() {
    super('La fecha de agenda debe usar el formato YYYY-MM-DD y ser válida.');
  }
}

export class FechaInicioInvalidaError extends DomainError {
  constructor() {
    super('La fecha de inicio debe tener un formato ISO-8601 válido e incluir una zona horaria.');
  }
}

export class CodigoCitaInvalidoError extends DomainError {
  constructor() {
    super('El código de cita debe seguir el formato CITA-001.');
  }
}

export class EstadoCitaDesconocidoError extends DomainError {
  constructor(estado: string) {
    super(`El estado de cita ${estado} no es reconocido.`);
  }
}

export class TransicionEstadoInvalidaError extends DomainError {
  constructor(estadoAnterior: string, estadoNuevo: string) {
    super(`No se puede cambiar una cita en estado ${estadoAnterior} a ${estadoNuevo}.`);
  }
}

export class HorarioSolapadoError extends DomainError {
  constructor(
    readonly conflicto?: {
      citaId: string;
      codigo: string;
      fechaInicio: Date;
      fechaFin: Date;
    },
  ) {
    super(
      conflicto
        ? `El especialista ya tiene una cita (${conflicto.codigo}) que se solapa con el horario solicitado.`
        : 'El horario seleccionado acaba de ser ocupado para este especialista.',
    );
  }
}
