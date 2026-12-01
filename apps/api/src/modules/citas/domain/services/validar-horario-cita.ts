import { ApplicationError } from '../../../../shared/application/application-error';

type HorarioDia = { inicio?: unknown; fin?: unknown };
type HorarioJson = Record<string, unknown>;

const DIA_ISO: Record<string, number> = {
  Monday: 1,
  Tuesday: 2,
  Wednesday: 3,
  Thursday: 4,
  Friday: 5,
  Saturday: 6,
  Sunday: 7,
};

const NOMBRE_DIA: Record<number, string> = {
  1: 'lunes',
  2: 'martes',
  3: 'miercoles',
  4: 'jueves',
  5: 'viernes',
  6: 'sabado',
  7: 'domingo',
};

function esObjetoJson(valor: unknown): valor is HorarioJson {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function horaEnMinutos(valor: unknown): number | undefined {
  if (typeof valor !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(valor)) {
    return undefined;
  }
  const [hora, minuto] = valor.split(':').map(Number);
  return hora * 60 + minuto;
}

function partesLocales(fecha: Date, zonaHoraria: string) {
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: zonaHoraria,
    weekday: 'long',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(fecha);
  const valor = (tipo: Intl.DateTimeFormatPartTypes) =>
    partes.find((parte) => parte.type === tipo)?.value;
  const weekday = valor('weekday');
  const year = valor('year');
  const month = valor('month');
  const day = valor('day');
  const hour = Number(valor('hour'));
  const minute = Number(valor('minute'));
  const diaIso = weekday ? DIA_ISO[weekday] : undefined;
  if (!diaIso || !year || !month || !day || !Number.isFinite(hour) || !Number.isFinite(minute)) {
    throw new ApplicationError(
      400,
      'INVALID_CLINIC_TIMEZONE',
      'No se pudo validar la cita con la zona horaria del consultorio.',
    );
  }
  return {
    fechaLocal: `${year}-${month}-${day}`,
    diaIso,
    minutos: hour * 60 + minute,
  };
}

function horarioConsultorioParaDia(horario: unknown, diaIso: number): HorarioDia | undefined {
  if (!esObjetoJson(horario)) return undefined;
  const nombreDia = NOMBRE_DIA[diaIso];
  for (const [clave, valor] of Object.entries(horario)) {
    if (!esObjetoJson(valor)) continue;
    const claveNormalizada = clave.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const coincideDia = claveNormalizada === nombreDia;
    const coincideSemanaLaboral = claveNormalizada === 'lunes_a_viernes' && diaIso >= 1 && diaIso <= 5;
    const coincideSabado = claveNormalizada === 'sabado' && diaIso === 6;
    if (coincideDia || coincideSemanaLaboral || coincideSabado) {
      return valor as HorarioDia;
    }
  }
  return undefined;
}

export function validarHorarioCita(
  inicio: Date,
  fin: Date,
  zonaHoraria: string,
  horarioAtencion: unknown,
  horarioEspecialista: unknown,
): void {
  if (inicio.getTime() <= Date.now()) {
    throw new ApplicationError(
      400,
      'APPOINTMENT_IN_PAST',
      'No se pueden agendar citas en una fecha u hora pasada.',
    );
  }

  const inicioLocal = partesLocales(inicio, zonaHoraria);
  const finLocal = partesLocales(fin, zonaHoraria);
  if (inicioLocal.diaIso === 7) {
    throw new ApplicationError(
      400,
      'SUNDAY_APPOINTMENT_NOT_ALLOWED',
      'La clínica no agenda citas los domingos.',
    );
  }
  if (inicioLocal.fechaLocal !== finLocal.fechaLocal) {
    throw new ApplicationError(
      400,
      'OUTSIDE_BUSINESS_HOURS',
      'La cita debe terminar dentro del mismo horario de atención.',
    );
  }

  const horarioClinica = horarioConsultorioParaDia(horarioAtencion, inicioLocal.diaIso);
  const apertura = horaEnMinutos(horarioClinica?.inicio);
  const cierre = horaEnMinutos(horarioClinica?.fin);
  if (
    apertura === undefined ||
    cierre === undefined ||
    cierre <= apertura ||
    inicioLocal.minutos < apertura ||
    finLocal.minutos > cierre
  ) {
    throw new ApplicationError(
      400,
      'OUTSIDE_BUSINESS_HOURS',
      'La hora solicitada está fuera del horario de atención del consultorio.',
    );
  }

  if (!esObjetoJson(horarioEspecialista) || Object.keys(horarioEspecialista).length === 0) {
    return;
  }
  const dias = horarioEspecialista.dias;
  const inicioEspecialista = horaEnMinutos(horarioEspecialista.inicio);
  const finEspecialista = horaEnMinutos(horarioEspecialista.fin);
  if (
    !Array.isArray(dias) ||
    !dias.every((dia) => Number.isInteger(dia) && dia >= 1 && dia <= 7) ||
    inicioEspecialista === undefined ||
    finEspecialista === undefined ||
    finEspecialista <= inicioEspecialista ||
    !dias.includes(inicioLocal.diaIso) ||
    inicioLocal.minutos < inicioEspecialista ||
    finLocal.minutos > finEspecialista
  ) {
    throw new ApplicationError(
      400,
      'OUTSIDE_SPECIALIST_HOURS',
      'La hora solicitada está fuera del horario laboral del especialista.',
    );
  }
}
