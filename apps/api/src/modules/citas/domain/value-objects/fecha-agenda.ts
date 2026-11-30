import { FechaAgendaInvalidaError } from '../errors/cita.errors';

export class FechaAgenda {
  private constructor(readonly value: string) {}

  static from(value: string): FechaAgenda {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      throw new FechaAgendaInvalidaError();
    }
    const parsed = new Date(`${value}T00:00:00.000Z`);
    if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
      throw new FechaAgendaInvalidaError();
    }
    return new FechaAgenda(value);
  }
}
