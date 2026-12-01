import { EstadoCitaDesconocidoError } from '../errors/cita.errors';

export const ESTADOS_CITA = [
  'PENDIENTE_CONFIRMACION',
  'RESERVADA',
  'REQUIERE_REPOSICION',
  'EN_ATENCION',
  'COMPLETADA',
  'CANCELADA',
  'EXPIRADA',
] as const;

export type EstadoCitaValor = (typeof ESTADOS_CITA)[number];

export const ESTADOS_QUE_BLOQUEAN_HORARIO = [
  'PENDIENTE_CONFIRMACION',
  'RESERVADA',
  'EN_ATENCION',
] as const;

const estadosTerminales: readonly EstadoCitaValor[] = ['COMPLETADA', 'CANCELADA'];

export class EstadoCita {
  private constructor(readonly value: EstadoCitaValor) {}

  static from(value: string): EstadoCita {
    if (!(ESTADOS_CITA as readonly string[]).includes(value)) {
      throw new EstadoCitaDesconocidoError(value);
    }
    return new EstadoCita(value as EstadoCitaValor);
  }

  puedeCambiarA(next: EstadoCita): boolean {
    return !estadosTerminales.includes(this.value) || this.value === next.value;
  }
}
