import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  construirGrillaCalendarioMes,
  NOMBRES_DIAS_CORTOS,
  NOMBRES_MESES,
} from '../../utils/periodos';

function hoyLocalIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Guayaquil',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function etiquetaFechaLarga(fechaIso: string): string {
  const [a, m, d] = fechaIso.split('-').map(Number);
  if (![a, m, d].every(Number.isFinite)) return fechaIso;
  const texto = new Intl.DateTimeFormat('es-EC', {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(Date.UTC(a, m - 1, d)));
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

interface CalendarioMesProps {
  /** Fecha seleccionada en formato YYYY-MM-DD */
  fechaSeleccionada: string;
  /** Callback al elegir una fecha válida */
  onSeleccionarFecha: (fecha: string) => void;
  /** Días de la semana en que atiende el especialista (0=Dom..6=Sáb). Si no se pasa, todos están habilitados. */
  diasLaborales?: number[];
  /** Cantidad de citas ya agendadas por fecha (YYYY-MM-DD → conteo) para mostrar ocupación visual */
  citasPorFecha?: Record<string, number>;
  /** Callback cuando cambia el mes visible (permite precargar citas del mes) */
  onCambioMesVisible?: (anio: number, mes: number) => void;
}

/**
 * Calendario mensual interactivo para el agendamiento clínico.
 * Muestra días laborales del especialista, ocupación por día y permite navegar mes a mes.
 */
export default function CalendarioMes({
  fechaSeleccionada,
  onSeleccionarFecha,
  diasLaborales,
  citasPorFecha = {},
  onCambioMesVisible,
}: CalendarioMesProps) {
  const fechaHoy = hoyLocalIso();
  const base = fechaSeleccionada || fechaHoy;
  const [anioInicial, mesInicial] = base.split('-').map(Number);

  const [anioVisible, setAnioVisible] = useState(
    () => anioInicial || Number(fechaHoy.slice(0, 4)),
  );
  const [mesVisible, setMesVisible] = useState(
    () => mesInicial || Number(fechaHoy.slice(5, 7)),
  );

  const celdas = useMemo(
    () => construirGrillaCalendarioMes(anioVisible, mesVisible),
    [anioVisible, mesVisible],
  );

  const setDiasLaborales = useMemo(
    () => (diasLaborales ? new Set(diasLaborales) : null),
    [diasLaborales],
  );

  function moverMes(delta: number) {
    let nuevoMes = mesVisible + delta;
    let nuevoAnio = anioVisible;
    if (nuevoMes < 1) {
      nuevoMes = 12;
      nuevoAnio -= 1;
    } else if (nuevoMes > 12) {
      nuevoMes = 1;
      nuevoAnio += 1;
    }
    setAnioVisible(nuevoAnio);
    setMesVisible(nuevoMes);
    onCambioMesVisible?.(nuevoAnio, nuevoMes);
  }

  function irAHoy() {
    const [a, m] = fechaHoy.split('-').map(Number);
    setAnioVisible(a);
    setMesVisible(m);
    onCambioMesVisible?.(a, m);
    onSeleccionarFecha(fechaHoy);
  }

  return (
    <div
      className="rounded-xl border border-[var(--borde-sutil)] bg-[var(--color-superficie)] p-4"
      aria-label="Calendario de selección de fecha"
    >
      {/* Cabecera de navegación del mes */}
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-[var(--color-tinta)]">
            {NOMBRES_MESES[mesVisible - 1]} {anioVisible}
          </h3>
          <button
            type="button"
            onClick={irAHoy}
            className="btn-tactil rounded-md border border-[var(--borde-control)] bg-[var(--color-inset)] px-2 py-0.5 text-xs font-medium text-[var(--color-tinta-secundaria)] hover:border-clinica-500 hover:text-clinica-700"
          >
            Hoy
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => moverMes(-1)}
            aria-label="Mes anterior"
            className="btn-tactil flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--borde-sutil)] text-[var(--color-tinta-secundaria)] hover:bg-[var(--color-inset)]"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => moverMes(1)}
            aria-label="Mes siguiente"
            className="btn-tactil flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--borde-sutil)] text-[var(--color-tinta-secundaria)] hover:bg-[var(--color-inset)]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Encabezados de días (Lunes a Domingo) */}
      <div className="mb-1.5 grid grid-cols-7 text-center">
        {NOMBRES_DIAS_CORTOS.map((dia) => (
          <div
            key={dia}
            className="py-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--color-tinta-terciaria)]"
          >
            {dia}
          </div>
        ))}
      </div>

      {/* Grilla mensual de 6 semanas */}
      <div className="grid grid-cols-7 gap-1" role="grid">
        {celdas.map((celda) => {
          const esPasado = celda.fecha < fechaHoy;
          const esHoy = celda.fecha === fechaHoy;
          const seleccionada = celda.fecha === fechaSeleccionada;
          const trabajaEseDia = setDiasLaborales ? setDiasLaborales.has(celda.diaSemana) : true;
          const conteoCitas = citasPorFecha[celda.fecha] ?? 0;
          const deshabilitada = esPasado || !trabajaEseDia;

          return (
            <button
              key={celda.fecha}
              type="button"
              disabled={deshabilitada}
              aria-pressed={seleccionada}
              aria-label={`${etiquetaFechaLarga(celda.fecha)}${conteoCitas > 0 ? `, ${conteoCitas} citas` : ''}${!trabajaEseDia ? ', especialista no atiende' : ''}`}
              onClick={() => {
                onSeleccionarFecha(celda.fecha);
                if (!celda.enMesActual) {
                  const [a, m] = celda.fecha.split('-').map(Number);
                  setAnioVisible(a);
                  setMesVisible(m);
                  onCambioMesVisible?.(a, m);
                }
              }}
              title={
                esPasado
                  ? 'Fecha pasada'
                  : !trabajaEseDia
                    ? 'El especialista seleccionado no atiende este día'
                    : conteoCitas > 0
                      ? `${conteoCitas} cita(s) registrada(s)`
                      : 'Disponible'
              }
              className={`btn-tactil relative flex min-h-[42px] flex-col items-center justify-center rounded-lg border text-sm tabular-nums ${
                seleccionada && !deshabilitada
                  ? 'border-clinica-600 bg-clinica-600 font-semibold text-white'
                  : esPasado
                    ? 'cursor-not-allowed border-transparent text-[var(--color-tinta-tenue)] opacity-45'
                    : !trabajaEseDia
                      ? 'cursor-not-allowed border-transparent bg-[var(--color-inset)]/70 text-[var(--color-tinta-terciaria)] opacity-60'
                      : !celda.enMesActual
                        ? 'border-transparent text-[var(--color-tinta-tenue)] hover:bg-[var(--color-inset)]'
                        : esHoy
                          ? 'border-clinica-200 bg-clinica-50 font-semibold text-clinica-700 hover:border-clinica-500'
                          : 'border-transparent text-[var(--color-tinta)] hover:border-[var(--borde-control)] hover:bg-[var(--color-inset)]'
              }`}
            >
              <span>{celda.diaNumero}</span>
              {/* Indicador de citas existentes en ese día */}
              {conteoCitas > 0 && !deshabilitada && (
                <span
                  className={`mt-0.5 flex items-center gap-0.5 text-[10px] leading-none ${
                    seleccionada ? 'text-clinica-100' : 'text-clinica-600'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      seleccionada ? 'bg-white' : 'bg-clinica-500'
                    }`}
                  />
                  {conteoCitas}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Leyenda compacta */}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[var(--borde-sutil)] pt-2.5 text-[11px] text-[var(--color-tinta-terciaria)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-clinica-600" />
          Día seleccionado
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-clinica-500" />
          Con citas agendadas
        </span>
        {setDiasLaborales && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded border border-[var(--borde-control)] bg-[var(--color-inset)]" />
            Sin jornada del especialista
          </span>
        )}
      </div>
    </div>
  );
}
