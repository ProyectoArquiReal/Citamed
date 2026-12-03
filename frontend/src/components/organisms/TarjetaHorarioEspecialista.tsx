import { useState } from 'react';
import { Clock, Trash2 } from 'lucide-react';
import { DIAS_SEMANA } from '../../constants/diasSemana';
import type { EspecialistaAdministrable } from '../../types/admin';

type HorarioEditable = EspecialistaAdministrable['horarioLaboral'];

interface TarjetaHorarioEspecialistaProps {
  especialista: EspecialistaAdministrable;
  puedeEditarHorario: boolean;
  puedeGestionarEspecialistas: boolean;
  onGuardarHorario: (horario: HorarioEditable) => Promise<void>;
  onAlternarActivo: () => Promise<void>;
}

/** Tarjeta que permite editar la jornada semanal de un especialista según permisos. */
export default function TarjetaHorarioEspecialista({
  especialista,
  puedeEditarHorario,
  puedeGestionarEspecialistas,
  onGuardarHorario,
  onAlternarActivo,
}: TarjetaHorarioEspecialistaProps) {
  const [dias, setDias] = useState<number[]>(especialista.horarioLaboral.dias);
  const [inicio, setInicio] = useState(especialista.horarioLaboral.inicio);
  const [fin, setFin] = useState(especialista.horarioLaboral.fin);
  const [guardando, setGuardando] = useState(false);

  const modificado =
    inicio !== especialista.horarioLaboral.inicio ||
    fin !== especialista.horarioLaboral.fin ||
    JSON.stringify([...dias].sort((a, b) => a - b)) !==
      JSON.stringify([...especialista.horarioLaboral.dias].sort((a, b) => a - b));

  async function guardar() {
    setGuardando(true);
    try {
      await onGuardarHorario({ dias, inicio, fin });
    } finally {
      setGuardando(false);
    }
  }

  function alternarDia(dia: number) {
    setDias((actuales) =>
      actuales.includes(dia)
        ? actuales.filter((actual) => actual !== dia)
        : [...actuales, dia].sort((a, b) => a - b),
    );
  }

  return (
    <article
      className={`rounded-xl border border-[var(--borde-sutil)] bg-[var(--color-superficie)] p-5 ${
        !especialista.activo ? 'opacity-60' : ''
      }`}
      aria-label={`Horario de ${especialista.nombreCompleto}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="font-semibold text-[var(--color-tinta)]">
              {especialista.nombreCompleto}
            </h3>
            {!especialista.activo && (
              <span className="rounded bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700">
                Inactivo
              </span>
            )}
          </div>
          <p className="text-xs text-[var(--color-tinta-terciaria)]">
            {especialista.especialidad} ·{' '}
            <span className="font-mono">{especialista.registroProfesional}</span>
            {especialista.sillonOCabina ? ` · ${especialista.sillonOCabina}` : ''}
          </p>
        </div>

        {puedeGestionarEspecialistas && (
          <button
            type="button"
            onClick={onAlternarActivo}
            className={`btn-tactil inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold ${
              especialista.activo
                ? 'border-rose-200 text-rose-700 hover:bg-rose-50'
                : 'border-clinica-500 text-clinica-700 hover:bg-clinica-50'
            }`}
          >
            {especialista.activo ? (
              <>
                <Trash2 className="h-3.5 w-3.5" />
                Retirar
              </>
            ) : (
              'Reactivar'
            )}
          </button>
        )}
      </div>

      {puedeEditarHorario ? (
        <div className="mt-4 flex flex-col gap-3 border-t border-[var(--borde-sutil)] pt-3 sm:flex-row sm:items-center sm:justify-between">
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label={`Días laborales de ${especialista.nombreCompleto}`}
          >
            <Clock className="mr-1 h-3.5 w-3.5 text-clinica-600" aria-hidden="true" />
            {DIAS_SEMANA.map((dia) => {
              const activo = dias.includes(dia.id);
              return (
                <button
                  key={dia.id}
                  type="button"
                  aria-pressed={activo}
                  onClick={() => alternarDia(dia.id)}
                  className={`btn-tactil rounded-md border px-2 py-1 text-xs font-semibold ${
                    activo
                      ? 'border-clinica-600 bg-clinica-600 text-white'
                      : 'border-[var(--borde-control)] bg-[var(--color-inset)] text-[var(--color-tinta-terciaria)]'
                  }`}
                >
                  {dia.corto}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="time"
              aria-label={`Hora de inicio de ${especialista.nombreCompleto}`}
              value={inicio}
              onChange={(event) => setInicio(event.target.value)}
              className="h-8 rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-2 font-mono text-xs"
            />
            <span className="text-xs text-[var(--color-tinta-terciaria)]">a</span>
            <input
              type="time"
              aria-label={`Hora de fin de ${especialista.nombreCompleto}`}
              value={fin}
              onChange={(event) => setFin(event.target.value)}
              className="h-8 rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-2 font-mono text-xs"
            />
            <button
              type="button"
              disabled={!modificado || guardando}
              onClick={guardar}
              className="btn-tactil h-8 rounded-lg bg-clinica-600 px-3 text-xs font-semibold text-white hover:bg-clinica-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {guardando ? 'Guardando...' : 'Guardar horario'}
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-4 border-t border-[var(--borde-sutil)] pt-3 text-sm text-[var(--color-tinta-secundaria)]">
          <p className="font-semibold">Horario laboral</p>
          <p className="mt-1 text-xs text-[var(--color-tinta-terciaria)]">
            {DIAS_SEMANA.filter((dia) => especialista.horarioLaboral.dias.includes(dia.id))
              .map((dia) => dia.corto)
              .join(', ')}{' '}
            · {especialista.horarioLaboral.inicio}–{especialista.horarioLaboral.fin}
          </p>
        </div>
      )}
    </article>
  );
}
