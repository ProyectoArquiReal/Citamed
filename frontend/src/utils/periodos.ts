import type { CitaResumen } from '../types/agenda';
import { ESTADOS } from '../constants/estados';
import { fechaLocal, horaLocal } from './fechas';

function sumarDiasUtc(fecha: string, dias: number): string {
  const [a, m, d] = fecha.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d + dias)).toISOString().slice(0, 10);
}

export type TipoPeriodo = 'dia' | 'semana' | 'mes' | 'anio' | 'rango';

export interface RangoFechas {
  desde: string; // YYYY-MM-DD
  hasta: string; // YYYY-MM-DD
}

export interface OpcionSemana {
  semana: number;
  desde: string;
  hasta: string;
  etiqueta: string;
}

export interface CeldaCalendario {
  fecha: string; // YYYY-MM-DD
  diaNumero: number;
  enMesActual: boolean;
  diaSemana: number; // 0 = Domingo ... 6 = Sábado
}

export const NOMBRES_MESES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
] as const;

export const NOMBRES_DIAS_CORTOS = [
  'Lun',
  'Mar',
  'Mié',
  'Jue',
  'Vie',
  'Sáb',
  'Dom',
] as const;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function aFechaIsoUtc(d: Date): string {
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

/**
 * Calcula el número de semana ISO-8601 (1..53) y el año ISO correspondiente a "YYYY-MM-DD".
 */
export function obtenerSemanaIso(fechaIso: string): { anio: number; semana: number } {
  const [a, m, d] = fechaIso.split('-').map(Number);
  const fecha = new Date(Date.UTC(a, m - 1, d));
  const diaSemana = fecha.getUTCDay() || 7; // 1 = Lunes ... 7 = Domingo
  fecha.setUTCDate(fecha.getUTCDate() + 4 - diaSemana);
  const inicioAnio = new Date(Date.UTC(fecha.getUTCFullYear(), 0, 1));
  const semana = Math.ceil(((fecha.getTime() - inicioAnio.getTime()) / 86_400_000 + 1) / 7);
  return { anio: fecha.getUTCFullYear(), semana };
}

/**
 * Devuelve el rango Lunes..Domingo de una semana ISO específica del año.
 */
export function obtenerRangoSemanaIso(anio: number, semana: number): RangoFechas {
  const cuatroEnero = new Date(Date.UTC(anio, 0, 4));
  const diaCuatroEnero = cuatroEnero.getUTCDay() || 7;
  const lunesSemana1 = new Date(cuatroEnero);
  lunesSemana1.setUTCDate(cuatroEnero.getUTCDate() - diaCuatroEnero + 1);

  const lunes = new Date(lunesSemana1);
  lunes.setUTCDate(lunesSemana1.getUTCDate() + (semana - 1) * 7);
  const domingo = new Date(lunes);
  domingo.setUTCDate(lunes.getUTCDate() + 6);

  return {
    desde: aFechaIsoUtc(lunes),
    hasta: aFechaIsoUtc(domingo),
  };
}

/**
 * Genera el catálogo completo de semanas ISO de un año (52 o 53) con etiquetas legibles.
 */
export function listarSemanasDelAnio(anio: number): OpcionSemana[] {
  const ultimoDia = new Date(Date.UTC(anio, 11, 28));
  const { semana: totalSemanas } = obtenerSemanaIso(aFechaIsoUtc(ultimoDia));
  const opciones: OpcionSemana[] = [];

  for (let s = 1; s <= totalSemanas; s += 1) {
    const rango = obtenerRangoSemanaIso(anio, s);
    opciones.push({
      semana: s,
      desde: rango.desde,
      hasta: rango.hasta,
      etiqueta: `Sem ${s} · ${formatearDiaMesCorto(rango.desde)} – ${formatearDiaMesCorto(rango.hasta)}`,
    });
  }
  return opciones;
}

export function formatearDiaMesCorto(fechaIso: string): string {
  const [a, m, d] = fechaIso.split('-').map(Number);
  return new Intl.DateTimeFormat('es-EC', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
  }).format(new Date(Date.UTC(a, m - 1, d)));
}

/**
 * Devuelve el primer y último día de un mes (mes 1..12).
 */
export function obtenerRangoMes(anio: number, mes: number): RangoFechas {
  const inicio = new Date(Date.UTC(anio, mes - 1, 1));
  const fin = new Date(Date.UTC(anio, mes, 0));
  return {
    desde: aFechaIsoUtc(inicio),
    hasta: aFechaIsoUtc(fin),
  };
}

/**
 * Devuelve el rango completo del año calendario [YYYY-01-01, YYYY-12-31].
 */
export function obtenerRangoAnio(anio: number): RangoFechas {
  return {
    desde: `${anio}-01-01`,
    hasta: `${anio}-12-31`,
  };
}

/**
 * Construye una grilla mensual de 42 celdas (6 filas x 7 columnas, iniciando en Lunes)
 * para el calendario interactivo de agendamiento.
 */
export function construirGrillaCalendarioMes(anio: number, mes: number): CeldaCalendario[] {
  const primerDia = new Date(Date.UTC(anio, mes - 1, 1));
  const diaSemanaLunes0 = (primerDia.getUTCDay() + 6) % 7; // 0 = Lunes ... 6 = Domingo
  const inicioGrilla = sumarDiasUtc(aFechaIsoUtc(primerDia), -diaSemanaLunes0);

  const celdas: CeldaCalendario[] = [];
  for (let i = 0; i < 42; i += 1) {
    const fecha = sumarDiasUtc(inicioGrilla, i);
    const [a, m, d] = fecha.split('-').map(Number);
    celdas.push({
      fecha,
      diaNumero: d,
      enMesActual: a === anio && m === mes,
      diaSemana: new Date(Date.UTC(a, m - 1, d)).getUTCDay(),
    });
  }
  return celdas;
}

function escaparCsv(valor: string): string {
  const texto = valor.replace(/"/g, '""');
  return /[",\n\r]/.test(texto) ? `"${texto}"` : texto;
}

/**
 * Genera texto CSV con BOM UTF-8 compatible con Google Sheets y Microsoft Excel.
 */
export function generarCsvCitas(citas: CitaResumen[]): string {
  const encabezados = [
    'Código',
    'Fecha',
    'Hora inicio',
    'Hora fin',
    'Paciente',
    'Documento',
    'Teléfono',
    'Servicio',
    'Tipo servicio',
    'Especialista',
    'Estado',
  ];

  const filas = citas.map((c) => [
    c.codigo,
    fechaLocal(c.fechaInicio),
    horaLocal(c.fechaInicio),
    horaLocal(c.fechaFin),
    c.pacienteNombre,
    c.pacienteDocumento ?? '',
    c.pacienteTelefono ?? '',
    c.servicio.nombre,
    c.servicio.tipo,
    c.especialista.nombreCompleto,
    ESTADOS[c.estado]?.etiqueta ?? c.estado,
  ]);

  return (
    '\uFEFF' +
    [encabezados, ...filas]
      .map((fila) => fila.map((celda) => escaparCsv(String(celda))).join(','))
      .join('\r\n')
  );
}

/**
 * Descarga un archivo CSV directamente desde el navegador.
 */
export function descargarCsvCitas(citas: CitaResumen[], nombreBase: string): void {
  const contenido = generarCsvCitas(citas);
  const blob = new Blob([contenido], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = `${nombreBase}.csv`;
  document.body.appendChild(enlace);
  enlace.click();
  document.body.removeChild(enlace);
  URL.revokeObjectURL(url);
}
