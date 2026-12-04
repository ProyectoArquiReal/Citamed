import { useEffect, useState } from 'react';
import { CalendarClock, RefreshCw } from 'lucide-react';
import type { Insumo, RecetaItem, ResumenReceta } from '../types/inventario';
import {
  listarInsumos,
  listarRecetas,
  MENSAJES_INVENTARIO,
} from '../services/inventarioService';
import { mensajeDeError, USANDO_MOCKS } from '../services/citasService';
import { getSession, tienePermisoSesion } from '../services/authService';
import Esqueleto from '../components/molecules/Esqueleto';
import PanelMensaje from '../components/molecules/PanelMensaje';
import EditorReceta from '../components/organisms/EditorReceta';

/**
 * Página /recetas — Gestión dedicada de recetas clínicas por procedimiento.
 * Lista procedimientos activos e inactivos con su estado de configuración y citas reservadas activas.
 */
export default function Recetas() {
  const puedeEditar = tienePermisoSesion(getSession(), 'inventario:gestionar');

  const [recetas, setRecetas] = useState<ResumenReceta[]>([]);
  const [insumos, setInsumos] = useState<Insumo[]>([]);
  const [seleccionadoId, setSeleccionadoId] = useState<string>('');
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [recargas, setRecargas] = useState(0);

  useEffect(() => {
    let cancelado = false;
    Promise.all([listarRecetas(), listarInsumos()])
      .then(([listaRecetas, listaInsumos]) => {
        if (cancelado) return;
        setRecetas(listaRecetas);
        setInsumos(listaInsumos);
        setSeleccionadoId((actual) => {
          if (actual && listaRecetas.some((r) => r.servicioId === actual)) return actual;
          return listaRecetas[0]?.servicioId ?? '';
        });
        setErrorCarga(null);
      })
      .catch((e) => {
        if (!cancelado) setErrorCarga(mensajeDeError(e, MENSAJES_INVENTARIO));
      })
      .finally(() => {
        if (!cancelado) setCargando(false);
      });

    return () => {
      cancelado = true;
    };
  }, [recargas]);

  function recargar() {
    setCargando(true);
    setErrorCarga(null);
    setRecargas((n) => n + 1);
  }

  function actualizarRecetaEnLista(servicioId: string, items: RecetaItem[]) {
    setRecetas((prev) =>
      prev.map((r) => (r.servicioId === servicioId ? { ...r, items: [...items] } : r)),
    );
  }

  const procedimientoSeleccionado =
    recetas.find((r) => r.servicioId === seleccionadoId) ?? recetas[0] ?? null;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-tinta)]">Recetas clínicas</h1>
          <p className="text-sm text-[var(--color-tinta-terciaria)]">
            Configura los insumos comprometidos por cada procedimiento. Las valoraciones no requieren receta.
          </p>
        </div>
        <button
          type="button"
          onClick={recargar}
          disabled={cargando}
          className="btn-tactil flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--borde-control)] bg-[var(--color-superficie)] text-[var(--color-tinta-secundaria)] hover:bg-[var(--color-inset)] disabled:opacity-50"
          aria-label="Actualizar recetas"
        >
          <RefreshCw className={`h-4 w-4 ${cargando ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {USANDO_MOCKS && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 ring-1 ring-amber-200/80">
          Mostrando <strong>datos de prueba</strong>. Para usar la API real configura{' '}
          <code>VITE_USE_MOCKS=false</code>.
        </p>
      )}
      {!puedeEditar && (
        <p className="rounded-lg bg-[var(--color-inset)] px-3 py-2 text-xs text-[var(--color-tinta-secundaria)]">
          Modo consulta: necesitas el permiso <code>inventario:gestionar</code> para crear, editar o eliminar recetas.
        </p>
      )}

      {cargando ? (
        <Esqueleto filas={4} />
      ) : errorCarga ? (
        <PanelMensaje
          tipo="error"
          titulo={errorCarga}
          accion={{ texto: 'Reintentar', onClick: recargar }}
        />
      ) : recetas.length === 0 ? (
        <PanelMensaje
          tipo="vacio"
          titulo="No hay procedimientos configurados"
          detalle="Las valoraciones no requieren receta."
        />
      ) : (
        <div className="grid gap-5 lg:grid-cols-12">
          <aside className="space-y-2 lg:col-span-5" aria-label="Procedimientos">
            {recetas.map((r) => {
              const seleccionado = procedimientoSeleccionado?.servicioId === r.servicioId;
              const configurada = r.items.length > 0;
              return (
                <button
                  key={r.servicioId}
                  type="button"
                  aria-pressed={seleccionado}
                  onClick={() => setSeleccionadoId(r.servicioId)}
                  className={`btn-tactil w-full rounded-xl border p-4 text-left transition-colors ${
                    seleccionado
                      ? 'border-clinica-500 bg-clinica-50/50 ring-1 ring-clinica-500/30'
                      : 'border-[var(--borde-sutil)] bg-[var(--color-superficie)] hover:bg-[var(--color-inset)]/60'
                  } ${!r.servicioActivo ? 'opacity-75' : ''}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-clinica-700">
                        {r.servicioCodigo}
                      </span>
                      {!r.servicioActivo && (
                        <span className="rounded bg-[var(--color-inset)] px-2 py-0.5 text-[11px] font-medium text-[var(--color-tinta-terciaria)]">
                          Inactivo
                        </span>
                      )}
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        configurada
                          ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                          : 'bg-[var(--color-inset)] text-[var(--color-tinta-terciaria)]'
                      }`}
                    >
                      {configurada
                        ? `Configurada (${r.items.length} ${r.items.length === 1 ? 'insumo' : 'insumos'})`
                        : 'Sin receta'}
                    </span>
                  </div>

                  <p className="mt-1 font-semibold text-[var(--color-tinta)]">
                    {r.servicioNombre}
                  </p>

                  <p className="mt-1.5 inline-flex items-center gap-1 text-xs text-[var(--color-tinta-terciaria)]">
                    <CalendarClock className="h-3.5 w-3.5" />
                    {r.citasReservadas}{' '}
                    {r.citasReservadas === 1 ? 'cita reservada' : 'citas reservadas'}
                  </p>
                </button>
              );
            })}
          </aside>

          <section className="lg:col-span-7">
            {procedimientoSeleccionado && (
              <EditorReceta
                key={`${procedimientoSeleccionado.servicioId}-${recargas}`}
                insumos={insumos}
                puedeEditar={puedeEditar}
                procedimiento={procedimientoSeleccionado}
                onRecetaGuardada={actualizarRecetaEnLista}
                onRecetaEliminada={(id) => actualizarRecetaEnLista(id, [])}
              />
            )}
          </section>
        </div>
      )}
    </div>
  );
}
