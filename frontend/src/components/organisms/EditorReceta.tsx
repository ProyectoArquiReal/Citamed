import { useEffect, useState } from 'react';
import { AlertTriangle, Loader2, Plus, Save, Trash2 } from 'lucide-react';
import type { Insumo, RecetaItem, ResumenReceta } from '../../types/inventario';
import {
  eliminarReceta,
  guardarReceta,
  MENSAJES_INVENTARIO,
} from '../../services/inventarioService';
import { mensajeDeError } from '../../services/citasService';
import { esCantidadRecetaValida } from '../../utils/stock';
import Aviso, { type TipoAviso } from '../atoms/Aviso';

interface Props {
  insumos: Insumo[]; // catálogo para elegir insumos y mostrar sus nombres
  puedeEditar: boolean; // solo usuarios con inventario:gestionar modifican recetas
  procedimiento: ResumenReceta;
  onRecetaGuardada?: (servicioId: string, items: RecetaItem[]) => void;
  onRecetaEliminada?: (servicioId: string) => void;
}

/**
 * Organismo: gestor de Receta de Procedimiento (PUT/DELETE /servicios/:id/receta).
 * La receta define qué stock se COMPROMETE al reservar una cita de ese procedimiento.
 */
export default function EditorReceta({
  insumos,
  puedeEditar,
  procedimiento,
  onRecetaGuardada,
  onRecetaEliminada,
}: Props) {
  const [items, setItems] = useState<RecetaItem[]>(() =>
    procedimiento.items.map((it) => ({ ...it })),
  );
  const [guardando, setGuardando] = useState(false);
  const [eliminando, setEliminando] = useState(false);
  const [aviso, setAviso] = useState<{ tipo: TipoAviso; texto: string } | null>(null);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 5000);
    return () => clearTimeout(t);
  }, [aviso]);

  const infoInsumo = (id: string) => insumos.find((i) => i.id === id);
  const nombreInsumo = (id: string) => infoInsumo(id)?.nombre ?? id;

  // Un insumo no puede repetirse dentro de la misma receta (UNIQUE servicio+insumo en BD).
  const disponiblesPara = (actual?: string) =>
    insumos.filter((i) => i.id === actual || !items.some((it) => it.insumoId === i.id));

  function agregarItem() {
    const libre = disponiblesPara()[0];
    if (libre) setItems((lista) => [...lista, { insumoId: libre.id, cantidadRequerida: 1 }]);
  }

  function actualizarItem(indice: number, cambio: Partial<RecetaItem>) {
    setItems((lista) => lista.map((it, i) => (i === indice ? { ...it, ...cambio } : it)));
  }

  const itemsValidos = items.every((it) => esCantidadRecetaValida(it.cantidadRequerida));
  const puedeGuardar = items.length > 0 && itemsValidos;
  const tieneRecetaGuardada = procedimiento.items.length > 0;

  async function guardar() {
    if (!puedeGuardar) return;
    setGuardando(true);
    setAviso(null);
    try {
      const guardados = await guardarReceta(procedimiento.servicioId, items);
      const unidadInsumo = guardados.length === 1 ? 'insumo' : 'insumos';
      onRecetaGuardada?.(procedimiento.servicioId, guardados);
      setAviso({
        tipo: 'ok',
        texto: `Receta de ${procedimiento.servicioNombre} guardada (${guardados.length} ${unidadInsumo}).`,
      });
    } catch (e) {
      setAviso({
        tipo: 'error',
        texto: mensajeDeError(e, { 404: MENSAJES_INVENTARIO[404] }),
      });
    } finally {
      setGuardando(false);
    }
  }

  async function manejarEliminar() {
    if (
      !window.confirm(
        `¿Eliminar la receta de "${procedimiento.servicioNombre}"? Solo se permite si el procedimiento está inactivo y sin citas reservadas.`,
      )
    ) {
      return;
    }
    setEliminando(true);
    setAviso(null);
    try {
      await eliminarReceta(procedimiento.servicioId);
      setItems([]);
      onRecetaEliminada?.(procedimiento.servicioId);
      setAviso({
        tipo: 'ok',
        texto: `Receta de ${procedimiento.servicioNombre} eliminada.`,
      });
    } catch (e) {
      setAviso({
        tipo: 'error',
        texto: mensajeDeError(e, {
          404: MENSAJES_INVENTARIO[404],
          409: 'No se puede eliminar la receta mientras el procedimiento esté activo o tenga citas reservadas.',
        }),
      });
    } finally {
      setEliminando(false);
    }
  }

  return (
    <div className="space-y-4 rounded-xl border border-[var(--borde-sutil)] bg-[var(--color-superficie)] p-5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--borde-sutil)] pb-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-semibold text-clinica-700">
              {procedimiento.servicioCodigo}
            </span>
            {!procedimiento.servicioActivo && (
              <span className="rounded bg-[var(--color-inset)] px-2 py-0.5 text-[11px] font-medium text-[var(--color-tinta-terciaria)]">
                Inactivo
              </span>
            )}
          </div>
          <h2 className="text-lg font-bold text-[var(--color-tinta)]">
            {procedimiento.servicioNombre}
          </h2>
          <p className="text-xs text-[var(--color-tinta-terciaria)]">
            Al reservar una cita de este procedimiento se comprometen estas cantidades del stock.
          </p>
        </div>

        <span
          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
            tieneRecetaGuardada
              ? 'bg-clinica-50 text-clinica-700 ring-1 ring-clinica-200/70'
              : 'bg-[var(--color-inset)] text-[var(--color-tinta-terciaria)]'
          }`}
        >
          {tieneRecetaGuardada
            ? `Configurada (${procedimiento.items.length} ${procedimiento.items.length === 1 ? 'insumo' : 'insumos'})`
            : 'Sin receta'}
        </span>
      </div>

      {procedimiento.citasReservadas > 0 && (
        <div
          role="note"
          className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <p>
            Este procedimiento tiene <strong>{procedimiento.citasReservadas}</strong>{' '}
            {procedimiento.citasReservadas === 1
              ? 'cita reservada activa'
              : 'citas reservadas activas'}
            . Los cambios aplicarán a futuras reservas y la receta no puede eliminarse mientras existan citas reservadas.
          </p>
        </div>
      )}

      {aviso && <Aviso tipo={aviso.tipo} texto={aviso.texto} />}

      {items.length === 0 ? (
        <p className="rounded-lg border border-dashed border-[var(--borde-control)] p-4 text-center text-sm text-[var(--color-tinta-terciaria)]">
          Este procedimiento todavía no tiene insumos en su receta.
        </p>
      ) : (
        <ul className="divide-y divide-[var(--borde-sutil)] rounded-lg border border-[var(--borde-sutil)]">
          {items.map((it, indice) => {
            const insumoActual = infoInsumo(it.insumoId);
            return (
              <li key={it.insumoId} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                {puedeEditar ? (
                  <select
                    value={it.insumoId}
                    onChange={(e) => actualizarItem(indice, { insumoId: e.target.value })}
                    className="min-w-0 flex-1 rounded-lg border border-[var(--borde-control)] bg-[var(--color-superficie)] px-2.5 py-1.5 text-sm"
                    aria-label="Insumo"
                  >
                    {disponiblesPara(it.insumoId).map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.nombre}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="flex-1 text-sm text-[var(--color-tinta)]">
                    {nombreInsumo(it.insumoId)}
                  </span>
                )}

                <div className="flex items-center gap-1.5">
                  {puedeEditar ? (
                    <input
                      type="number"
                      min={0.001}
                      step="any"
                      value={it.cantidadRequerida}
                      onChange={(e) =>
                        actualizarItem(indice, { cantidadRequerida: Number(e.target.value) })
                      }
                      className="w-24 rounded-lg border border-[var(--borde-control)] px-2 py-1.5 text-right text-sm tabular-nums"
                      aria-label="Cantidad requerida"
                    />
                  ) : (
                    <span className="w-20 text-right text-sm font-semibold tabular-nums">
                      × {it.cantidadRequerida}
                    </span>
                  )}
                  {insumoActual && (
                    <span className="font-mono text-[11px] text-[var(--color-tinta-terciaria)]">
                      {insumoActual.unidadMedida}
                    </span>
                  )}
                </div>

                {puedeEditar && (
                  <button
                    type="button"
                    onClick={() => setItems((lista) => lista.filter((_, i) => i !== indice))}
                    className="rounded-lg p-1.5 text-[var(--color-tinta-terciaria)] hover:bg-rose-50 hover:text-rose-600"
                    aria-label={`Quitar ${nombreInsumo(it.insumoId)}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {puedeEditar && items.length === 0 && (
        <p className="text-xs text-[var(--color-tinta-terciaria)]">
          {tieneRecetaGuardada
            ? 'Una receta no puede quedar vacía. Agrega al menos un insumo o usa «Eliminar receta».'
            : 'Agrega al menos 1 insumo para guardar la receta.'}
        </p>
      )}

      {!itemsValidos && (
        <p className="text-xs text-rose-600">
          Cada cantidad debe ser mayor a 0 y tener hasta 3 decimales.
        </p>
      )}

      {puedeEditar && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={agregarItem}
            disabled={guardando || eliminando || disponiblesPara().length === 0}
            className="btn-tactil inline-flex items-center gap-1.5 rounded-lg border border-[var(--borde-control)] px-3 py-2 text-sm text-[var(--color-tinta-secundaria)] hover:bg-[var(--color-inset)] disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            Agregar insumo
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {tieneRecetaGuardada && (
              <button
                type="button"
                onClick={manejarEliminar}
                disabled={guardando || eliminando}
                className="btn-tactil inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {eliminando ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
                Eliminar receta
              </button>
            )}

            <button
              type="button"
              onClick={guardar}
              disabled={guardando || eliminando || !puedeGuardar}
              className="btn-tactil inline-flex items-center gap-2 rounded-lg bg-clinica-600 px-4 py-2 text-sm font-medium text-white hover:bg-clinica-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {guardando ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              Guardar receta
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
