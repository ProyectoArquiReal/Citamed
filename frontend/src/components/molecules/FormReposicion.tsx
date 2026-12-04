import { useState, type FormEvent } from "react";
import { Loader2, PackagePlus, X } from "lucide-react";
import type { Insumo, ReponerInsumoRequest } from "../../types/inventario";
import { formatearUnidadMedida } from "../../utils/stock";

interface Props {
  insumo: Insumo;
  guardando: boolean;
  error: string | null;
  onGuardar: (payload: ReponerInsumoRequest) => void;
  onCerrar: () => void;
}

// Molécula: formulario de reposición de bodega (ventana modal).
// Reponer SOLO aumenta el Stock Físico; el Stock Comprometido depende de las citas, no de la bodega.
export default function FormReposicion({ insumo, guardando, error, onGuardar, onCerrar }: Props) {
  const [cantidad, setCantidad] = useState("");
  const [motivo, setMotivo] = useState("Compra a proveedor");

  const cantidadNumero = Number(cantidad);
  // Validación en el cliente para feedback inmediato; el backend vuelve a validar (422).
  const cantidadValida = Number.isInteger(cantidadNumero) && cantidadNumero > 0;
  const unidadStockActual = formatearUnidadMedida(insumo.unidadMedida, insumo.stockFisico);

  function enviar(e: FormEvent) {
    e.preventDefault();
    if (!cantidadValida || guardando) return;
    onGuardar({ cantidad: cantidadNumero, motivo: motivo.trim() || "Reposición" });
  }

  return (
    <div className="fixed inset-0 z-20 flex items-end justify-center bg-slate-900/40 p-4 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="titulo-reposicion">
      <form onSubmit={enviar} className="w-full max-w-md space-y-4 rounded-xl bg-white p-5 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="titulo-reposicion" className="text-lg font-semibold text-slate-900">Registrar reposición</h2>
            <p className="text-sm text-slate-500">{insumo.nombre}</p>
          </div>
          <button type="button" onClick={onCerrar} className="rounded-lg p-1 text-slate-500 hover:bg-slate-100" aria-label="Cerrar">
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
          Stock físico actual: <strong>{insumo.stockFisico}</strong> {unidadStockActual}
          {cantidadValida && (
            <>
              {" "}→ quedará en <strong className="text-emerald-700">{insumo.stockFisico + cantidadNumero}</strong>
            </>
          )}
        </p>

        <label className="block text-sm font-medium text-slate-700">
          Cantidad recibida
          <input
            type="number"
            min={1}
            step={1}
            required
            autoFocus
            value={cantidad}
            onChange={(e) => setCantidad(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 focus:border-clinica-500 focus:outline-none focus:ring-2 focus:ring-clinica-100"
          />
        </label>
        {cantidad !== "" && !cantidadValida && (
          <p className="text-xs text-rose-600">La cantidad debe ser un número entero mayor a 0.</p>
        )}

        <label className="block text-sm font-medium text-slate-700">
          Motivo
          <input
            type="text"
            maxLength={120}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 focus:border-clinica-500 focus:outline-none focus:ring-2 focus:ring-clinica-100"
          />
        </label>

        {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700 ring-1 ring-rose-200">{error}</p>}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCerrar} className="rounded-lg px-4 py-2 text-sm text-slate-600 hover:bg-slate-100">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={!cantidadValida || guardando}
            className="inline-flex items-center gap-2 rounded-lg bg-clinica-600 px-4 py-2 text-sm font-medium text-white hover:bg-clinica-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {guardando ? <Loader2 className="h-4 w-4 animate-spin" /> : <PackagePlus className="h-4 w-4" />}
            Guardar reposición
          </button>
        </div>
      </form>
    </div>
  );
}
