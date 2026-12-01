import { useEffect, useState } from "react";
import { Loader2, Plus, Save, Trash2 } from "lucide-react";
import type { Servicio } from "../../types/agenda";
import type { Insumo, RecetaItem } from "../../types/inventario";
import { guardarReceta, listarProcedimientos, obtenerReceta, MENSAJES_INVENTARIO } from "../../services/inventarioService";
import { mensajeDeError } from "../../services/citasService";
import { esCantidadRecetaValida } from "../../utils/stock";
import Aviso, { type TipoAviso } from "../atoms/Aviso";
import Esqueleto from "../molecules/Esqueleto";
import PanelMensaje from "../molecules/PanelMensaje";

interface Props {
  insumos: Insumo[]; // catálogo para elegir insumos y mostrar sus nombres
  puedeEditar: boolean; // solo ADMIN_BODEGA modifica recetas
}

// Organismo: gestor de Recetas de Procedimiento (GET/PUT /servicios/:id/receta).
// La receta define qué stock se COMPROMETE al reservar una cita de ese procedimiento.
export default function EditorReceta({ insumos, puedeEditar }: Props) {
  const [procedimientos, setProcedimientos] = useState<Servicio[]>([]);
  const [servicioId, setServicioId] = useState("");
  const [items, setItems] = useState<RecetaItem[]>([]);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ tipo: TipoAviso; texto: string } | null>(null);

  // 1) Catálogo de procedimientos (las VALORACIONES no tienen receta).
  useEffect(() => {
    let cancelado = false;
    listarProcedimientos()
      .then((lista) => {
        if (cancelado) return;
        setProcedimientos(lista);
        if (lista.length > 0) setServicioId(lista[0].id);
        else setCargando(false);
      })
      .catch((e) => {
        if (cancelado) return;
        setError(mensajeDeError(e, MENSAJES_INVENTARIO));
        setCargando(false);
      });
    return () => {
      cancelado = true;
    };
  }, []);

  // 2) Receta del procedimiento elegido (con `cancelado` por si se cambia rápido de servicio).
  useEffect(() => {
    if (!servicioId) return;
    let cancelado = false;
    obtenerReceta(servicioId)
      .then((receta) => {
        if (!cancelado) setItems(receta);
      })
      .catch((e) => {
        if (!cancelado) setError(mensajeDeError(e, MENSAJES_INVENTARIO));
      })
      .finally(() => {
        if (!cancelado) setCargando(false);
      });
    return () => {
      cancelado = true;
    };
  }, [servicioId]);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 4000);
    return () => clearTimeout(t);
  }, [aviso]);

  function elegirServicio(id: string) {
    if (id === servicioId) return;
    setCargando(true);
    setError(null);
    setServicioId(id);
  }

  const nombreInsumo = (id: string) => insumos.find((i) => i.id === id)?.nombre ?? id;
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

  async function guardar() {
    if (!itemsValidos) return;
    setGuardando(true);
    setAviso(null);
    try {
      await guardarReceta(servicioId, items);
      const nombre = procedimientos.find((p) => p.id === servicioId)?.nombre ?? "procedimiento";
      const unidadInsumo = items.length === 1 ? "insumo" : "insumos";
      setAviso({ tipo: "ok", texto: `Receta de ${nombre} guardada (${items.length} ${unidadInsumo}).` });
    } catch (e) {
      setAviso({ tipo: "error", texto: mensajeDeError(e, MENSAJES_INVENTARIO) });
    } finally {
      setGuardando(false);
    }
  }

  if (error && procedimientos.length === 0) return <PanelMensaje tipo="error" titulo={error} />;
  if (!cargando && procedimientos.length === 0) {
    return <PanelMensaje tipo="vacio" titulo="No hay procedimientos configurados" detalle="Las valoraciones no requieren receta." />;
  }

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <label className="block text-sm font-medium text-slate-700">
        Procedimiento
        <select
          value={servicioId}
          onChange={(e) => elegirServicio(e.target.value)}
          className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 sm:w-80 focus:border-clinica-500 focus:outline-none focus:ring-2 focus:ring-clinica-100"
        >
          {procedimientos.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nombre}
            </option>
          ))}
        </select>
      </label>
      <p className="text-xs text-slate-500">
        Al reservar una cita de este procedimiento se comprometen estas cantidades del stock. Las valoraciones no tienen receta.
      </p>

      {aviso && <Aviso tipo={aviso.tipo} texto={aviso.texto} />}

      {cargando ? (
        <Esqueleto filas={2} />
      ) : error ? (
        <PanelMensaje tipo="error" titulo={error} />
      ) : (
        <>
          {items.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-300 p-4 text-center text-sm text-slate-500">
              Este procedimiento todavía no tiene insumos en su receta.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {items.map((it, indice) => (
                <li key={it.insumoId} className="flex flex-wrap items-center gap-3 px-3 py-2">
                  {puedeEditar ? (
                    <select
                      value={it.insumoId}
                      onChange={(e) => actualizarItem(indice, { insumoId: e.target.value })}
                      className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm"
                      aria-label="Insumo"
                    >
                      {disponiblesPara(it.insumoId).map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.nombre}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="flex-1 text-sm text-slate-700">{nombreInsumo(it.insumoId)}</span>
                  )}
                  {puedeEditar ? (
                    <input
                      type="number"
                      min={0.001}
                      step="any"
                      value={it.cantidadRequerida}
                      onChange={(e) => actualizarItem(indice, { cantidadRequerida: Number(e.target.value) })}
                      className="w-20 rounded-lg border border-slate-200 px-2 py-1.5 text-right text-sm"
                      aria-label="Cantidad requerida"
                    />
                  ) : (
                    <span className="w-20 text-right text-sm font-semibold tabular-nums">× {it.cantidadRequerida}</span>
                  )}
                  {puedeEditar && (
                    <button
                      onClick={() => setItems((lista) => lista.filter((_, i) => i !== indice))}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      aria-label={`Quitar ${nombreInsumo(it.insumoId)}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}

          {!itemsValidos && <p className="text-xs text-rose-600">Cada cantidad debe ser mayor a 0 y tener hasta 3 decimales.</p>}

          {puedeEditar && (
            <div className="flex flex-wrap justify-between gap-2">
              <button
                onClick={agregarItem}
                disabled={disponiblesPara().length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                Agregar insumo
              </button>
              <button
                onClick={guardar}
                disabled={guardando || !itemsValidos}
                className="inline-flex items-center gap-2 rounded-lg bg-clinica-600 px-4 py-2 text-sm font-medium text-white hover:bg-clinica-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {guardando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Guardar receta
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
