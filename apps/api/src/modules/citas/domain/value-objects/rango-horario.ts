import { FechaInicioInvalidaError } from '../errors/cita.errors';

export class RangoHorario {
  private constructor(
    readonly fechaInicio: string,
    readonly fechaFin: string,
  ) {}

  static desdeDuracion(fechaInicio: string, duracionMinutos: number): RangoHorario {
    if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}T.*(?:Z|[+-][0-9]{2}:[0-9]{2})$/.test(fechaInicio)) {
      throw new FechaInicioInvalidaError();
    }
    const start = new Date(fechaInicio);
    if (
      Number.isNaN(start.getTime()) ||
      !Number.isFinite(duracionMinutos) ||
      duracionMinutos <= 0
    ) {
      throw new FechaInicioInvalidaError();
    }
    return new RangoHorario(
      start.toISOString(),
      new Date(start.getTime() + duracionMinutos * 60_000).toISOString(),
    );
  }
}
