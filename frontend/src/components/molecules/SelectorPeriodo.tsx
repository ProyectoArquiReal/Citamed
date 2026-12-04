import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import {
  listarSemanasDelAnio,
  NOMBRES_MESES,
  obtenerRangoAnio,
  obtenerRangoMes,
  obtenerRangoSemanaIso,
  obtenerSemanaIso,
  type RangoFechas,
  type TipoPeriodo,
} from '../../utils/periodos';
import { hoy, sumarDias } from '../../utils/fechas';

interface SelectorPeriodoProps {
  tipo: TipoPeriodo;
  rango: RangoFechas;
  cargando: boolean;
  onCambiarPeriodo: (tipo: TipoPeriodo, rango: RangoFechas) => void;
  onRecargar: () => void;
}

const PESTANAS_PERIODO: { id: TipoPeriodo; etiqueta: string }[] = [
  { id: 'dia', etiqueta: 'Día' },
  { id: 'semana', etiqueta: 'Semana' },
  { id: 'mes', etiqueta: 'Mes' },
  { id: 'anio', etiqueta: 'Año' },
  { id: 'rango', etiqueta: 'Rango' },
];

/**
 * Control unificado para elegir el período de consulta de citas:
 * Día, Semana (eligiendo qué semana), Mes (eligiendo qué mes), Año o Rango libre.
 */
export default function SelectorPeriodo({
  tipo,
  rango,
  cargando,
  onCambiarPeriodo,
  onRecargar,
}: SelectorPeriodoProps) {
  const fechaHoy = hoy();
  const [anioDesde, mesDesde] = rango.desde.split('-').map(Number);
  const semanaActual = obtenerSemanaIso(rango.desde);
  const semanasDelAnio = listarSemanasDelAnio(semanaActual.anio);
  const aniosDisponibles = Array.from(
    { length: 7 },
    (_, i) => Number(fechaHoy.slice(0, 4)) - 3 + i,
  );

  function cambiarTipo(nuevoTipo: TipoPeriodo) {
    if (nuevoTipo === tipo) return;
    const base = rango.desde || fechaHoy;
    const [a, m] = base.split('-').map(Number);

    if (nuevoTipo === 'dia') {
      onCambiarPeriodo('dia', { desde: base, hasta: base });
    } else if (nuevoTipo === 'semana') {
      const iso = obtenerSemanaIso(base);
      onCambiarPeriodo('semana', obtenerRangoSemanaIso(iso.anio, iso.semana));
    } else if (nuevoTipo === 'mes') {
      onCambiarPeriodo('mes', obtenerRangoMes(a, m));
    } else if (nuevoTipo === 'anio') {
      onCambiarPeriodo('anio', obtenerRangoAnio(a));
    } else {
      onCambiarPeriodo('rango', { desde: base, hasta: sumarDias(base, 14) });
    }
  }

  function navegar(direccion: -1 | 1) {
    if (tipo === 'dia') {
      const nueva = sumarDias(rango.desde, direccion);
      onCambiarPeriodo('dia', { desde: nueva, hasta: nueva });
      return;
    }
    if (tipo === 'semana') {
      const nuevaBase = sumarDias(rango.desde, direccion * 7);
      const iso = obtenerSemanaIso(nuevaBase);
      onCambiarPeriodo('semana', obtenerRangoSemanaIso(iso.anio, iso.semana));
      return;
    }
    if (tipo === 'mes') {
      let m = mesDesde + direccion;
      let a = anioDesde;
      if (m < 1) {
        m = 12;
        a -= 1;
      } else if (m > 12) {
        m = 1;
        a += 1;
      }
      onCambiarPeriodo('mes', obtenerRangoMes(a, m));
      return;
    }
    if (tipo === 'anio') {
      onCambiarPeriodo('anio', obtenerRangoAnio(anioDesde + direccion));
    }
  }

  function irAlActual() {
    const [a, m] = fechaHoy.split('-').map(Number);
    if (tipo === 'dia') onCambiarPeriodo('dia', { desde: fechaHoy, hasta: fechaHoy });
    else if (tipo === 'semana') {
      const iso = obtenerSemanaIso(fechaHoy);
      onCambiarPeriodo('semana', obtenerRangoSemanaIso(iso.anio, iso.semana));
    } else if (tipo === 'mes') {
      onCambiarPeriodo('mes', obtenerRangoMes(a, m));
    } else if (tipo === 'anio') {
      onCambiarPeriodo('anio', obtenerRangoAnio(a));
    } else {
      onCambiarPeriodo('rango', { desde: fechaHoy, hasta: sumarDias(fechaHoy, 14) });
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-[var(--borde-sutil)] bg-[var(--color-superficie)] p-3 lg:flex-row lg:items-center lg:justify-between">
      {/* Selector segmentado de granularidad */}
      <div
        role="tablist"
        aria-label="Granularidad del período"
        className="inline-flex w-fit rounded-lg bg-[var(--color-inset)] p-1"
      >
        {PESTANAS_PERIODO.map((p) => {
          const activa = tipo === p.id;
          return (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={activa}
              onClick={() => cambiarTipo(p.id)}
              className={`btn-tactil rounded-md px-3 py-1.5 text-xs font-semibold ${
                activa
                  ? 'bg-[var(--color-superficie)] text-clinica-700 shadow-xs'
                  : 'text-[var(--color-tinta-secundaria)] hover:text-[var(--color-tinta)]'
              }`}
            >
              {p.etiqueta}
            </button>
          );
        })}
      </div>

      {/* Controles específicos según el período elegido */}
      <div className="flex flex-wrap items-center gap-2">
        {tipo !== 'rango' && (
          <button
            type="button"
            onClick={() => navegar(-1)}
            disabled={cargando}
            aria-label="Período anterior"
            className="btn-tactil flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--borde-control)] bg-[var(--color-superficie)] text-[var(--color-tinta-secundaria)] hover:bg-[var(--color-inset)] disabled:opacity-50"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        )}

        {tipo === 'dia' && (
          <input
            type="date"
            aria-label="Seleccionar día"
            value={rango.desde}
            onChange={(e) => {
              if (e.target.value) {
                onCambiarPeriodo('dia', { desde: e.target.value, hasta: e.target.value });
              }
            }}
            className="h-9 rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-3 text-sm tabular-nums text-[var(--color-tinta)]"
          />
        )}

        {tipo === 'semana' && (
          <>
            <select
              aria-label="Seleccionar semana"
              value={semanaActual.semana}
              onChange={(e) => {
                const s = Number(e.target.value);
                onCambiarPeriodo('semana', obtenerRangoSemanaIso(semanaActual.anio, s));
              }}
              className="h-9 rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-3 text-sm tabular-nums text-[var(--color-tinta)]"
            >
              {semanasDelAnio.map((op) => (
                <option key={op.semana} value={op.semana}>
                  {op.etiqueta}
                </option>
              ))}
            </select>
            <select
              aria-label="Seleccionar año de la semana"
              value={semanaActual.anio}
              onChange={(e) => {
                const a = Number(e.target.value);
                onCambiarPeriodo('semana', obtenerRangoSemanaIso(a, Math.min(semanaActual.semana, 52)));
              }}
              className="h-9 rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-2.5 text-sm tabular-nums text-[var(--color-tinta)]"
            >
              {aniosDisponibles.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </>
        )}

        {tipo === 'mes' && (
          <>
            <select
              aria-label="Seleccionar mes"
              value={mesDesde}
              onChange={(e) => {
                onCambiarPeriodo('mes', obtenerRangoMes(anioDesde, Number(e.target.value)));
              }}
              className="h-9 rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-3 text-sm text-[var(--color-tinta)]"
            >
              {NOMBRES_MESES.map((nombre, idx) => (
                <option key={nombre} value={idx + 1}>
                  {nombre}
                </option>
              ))}
            </select>
            <select
              aria-label="Seleccionar año del mes"
              value={anioDesde}
              onChange={(e) => {
                onCambiarPeriodo('mes', obtenerRangoMes(Number(e.target.value), mesDesde));
              }}
              className="h-9 rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-2.5 text-sm tabular-nums text-[var(--color-tinta)]"
            >
              {aniosDisponibles.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </>
        )}

        {tipo === 'anio' && (
          <select
            aria-label="Seleccionar año"
            value={anioDesde}
            onChange={(e) => {
              onCambiarPeriodo('anio', obtenerRangoAnio(Number(e.target.value)));
            }}
            className="h-9 rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-3 text-sm font-medium tabular-nums text-[var(--color-tinta)]"
          >
            {aniosDisponibles.map((a) => (
              <option key={a} value={a}>
                Año {a}
              </option>
            ))}
          </select>
        )}

        {tipo === 'rango' && (
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs font-medium text-[var(--color-tinta-terciaria)]">
              Desde
              <input
                type="date"
                aria-label="Fecha desde"
                value={rango.desde}
                onChange={(e) => {
                  if (e.target.value) {
                    const hasta = e.target.value > rango.hasta ? e.target.value : rango.hasta;
                    onCambiarPeriodo('rango', { desde: e.target.value, hasta });
                  }
                }}
                className="h-9 rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-2.5 text-sm tabular-nums text-[var(--color-tinta)]"
              />
            </label>
            <label className="flex items-center gap-1.5 text-xs font-medium text-[var(--color-tinta-terciaria)]">
              Hasta
              <input
                type="date"
                aria-label="Fecha hasta"
                min={rango.desde}
                value={rango.hasta}
                onChange={(e) => {
                  if (e.target.value) {
                    onCambiarPeriodo('rango', { desde: rango.desde, hasta: e.target.value });
                  }
                }}
                className="h-9 rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-2.5 text-sm tabular-nums text-[var(--color-tinta)]"
              />
            </label>
          </div>
        )}

        {tipo !== 'rango' && (
          <button
            type="button"
            onClick={() => navegar(1)}
            disabled={cargando}
            aria-label="Período siguiente"
            className="btn-tactil flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--borde-control)] bg-[var(--color-superficie)] text-[var(--color-tinta-secundaria)] hover:bg-[var(--color-inset)] disabled:opacity-50"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        )}

        <button
          type="button"
          onClick={irAlActual}
          disabled={cargando}
          className="btn-tactil h-9 rounded-lg border border-[var(--borde-control)] bg-[var(--color-superficie)] px-3 text-xs font-semibold text-clinica-700 hover:bg-clinica-50 disabled:opacity-50"
        >
          Actual
        </button>

        <button
          type="button"
          onClick={onRecargar}
          disabled={cargando}
          aria-label="Actualizar citas"
          className="btn-tactil flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--borde-control)] bg-[var(--color-superficie)] text-[var(--color-tinta-secundaria)] hover:bg-[var(--color-inset)] disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${cargando ? 'animate-spin' : ''}`} />
        </button>
      </div>
    </div>
  );
}
