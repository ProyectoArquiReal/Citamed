import { CodigoCitaInvalidoError } from '../errors/cita.errors';

export class CodigoCita {
  private constructor(readonly value: string) {}

  static from(value: string): CodigoCita {
    if (!/^CITA-\d{3,}$/.test(value)) {
      throw new CodigoCitaInvalidoError();
    }
    return new CodigoCita(value);
  }
}
