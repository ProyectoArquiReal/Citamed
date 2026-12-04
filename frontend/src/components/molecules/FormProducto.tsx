import { useState, type FormEvent } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import type {
  ActualizarInsumoRequest,
  CrearInsumoRequest,
  Insumo,
} from '../../types/inventario';

interface FormProductoProps {
  insumoEditar?: Insumo | null;
  guardando: boolean;
  error: string | null;
  onCrear: (payload: CrearInsumoRequest) => Promise<void>;
  onActualizar: (id: string, payload: ActualizarInsumoRequest) => Promise<void>;
  onCerrar: () => void;
}

const UNIDADES_COMUNES = ['UNIDAD', 'KIT', 'CAJA', 'CARTUCHO', 'ML', 'G', 'PAR'];

/**
 * Modal de creación y edición de productos/insumos del catálogo de inventario.
 */
export default function FormProducto({
  insumoEditar,
  guardando,
  error,
  onCrear,
  onActualizar,
  onCerrar,
}: FormProductoProps) {
  const esEdicion = Boolean(insumoEditar);
  const [sku, setSku] = useState(insumoEditar?.sku ?? '');
  const [nombre, setNombre] = useState(insumoEditar?.nombre ?? '');
  const [categoria, setCategoria] = useState(insumoEditar?.categoria ?? 'GENERAL');
  const [unidadMedida, setUnidadMedida] = useState(insumoEditar?.unidadMedida ?? 'UNIDAD');
  const [stockFisico, setStockFisico] = useState(String(insumoEditar?.stockFisico ?? 10));
  const [stockMinimo, setStockMinimo] = useState(String(insumoEditar?.stockMinimo ?? 5));
  const [esCritico, setEsCritico] = useState(insumoEditar?.esCritico ?? true);

  async function manejarEnvio(e: FormEvent) {
    e.preventDefault();
    if (esEdicion && insumoEditar) {
      await onActualizar(insumoEditar.id, {
        nombre: nombre.trim(),
        categoria: categoria.trim() || 'GENERAL',
        unidadMedida: unidadMedida.trim() || 'UNIDAD',
        stockMinimo: Number(stockMinimo),
        esCritico,
      });
    } else {
      await onCrear({
        sku: sku.trim().toUpperCase(),
        nombre: nombre.trim(),
        categoria: categoria.trim() || 'GENERAL',
        unidadMedida: unidadMedida.trim() || 'UNIDAD',
        stockFisico: Number(stockFisico),
        stockMinimo: Number(stockMinimo),
        esCritico,
      });
    }
  }

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/35 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-modal-producto"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[var(--borde-sutil)] bg-[var(--color-superficie)] p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="titulo-modal-producto" className="text-lg font-bold text-[var(--color-tinta)]">
            {esEdicion ? 'Editar producto' : 'Nuevo producto en inventario'}
          </h2>
          <button
            type="button"
            onClick={onCerrar}
            disabled={guardando}
            aria-label="Cerrar"
            className="rounded-lg p-1.5 text-[var(--color-tinta-terciaria)] hover:bg-[var(--color-inset)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={manejarEnvio} className="space-y-4">
          {esEdicion && insumoEditar?.recetasVinculadas && insumoEditar.recetasVinculadas.length > 0 && (
            <div
              role="note"
              className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div className="space-y-0.5">
                <p className="font-semibold">
                  Insumo vinculado a {insumoEditar.recetasVinculadas.length}{' '}
                  {insumoEditar.recetasVinculadas.length === 1 ? 'receta' : 'recetas'}:{' '}
                  {insumoEditar.recetasVinculadas.map((r) => r.servicioNombre).join(', ')}.
                </p>
                <p>
                  Si cambias la unidad de medida, revisa las cantidades configuradas en Recetas.
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {!esEdicion && (
              <div>
                <label
                  htmlFor="producto-sku"
                  className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]"
                >
                  SKU / Código *
                </label>
                <input
                  id="producto-sku"
                  type="text"
                  required
                  minLength={2}
                  placeholder="Ej. OD-GUANTES-M"
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-3 font-mono text-sm uppercase"
                />
              </div>
            )}

            <div className={esEdicion ? 'sm:col-span-2' : ''}>
              <label
                htmlFor="producto-categoria"
                className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]"
              >
                Categoría
              </label>
              <input
                id="producto-categoria"
                type="text"
                placeholder="Ej. ENDODONCIA, BIOSEGURIDAD"
                value={categoria}
                onChange={(e) => setCategoria(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-3 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="producto-nombre"
                className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]"
              >
                Nombre del producto *
              </label>
              <input
                id="producto-nombre"
                type="text"
                required
                minLength={2}
                placeholder="Ej. Guantes de nitrilo talla M"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-3 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="producto-unidad"
                className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]"
              >
                Unidad de medida *
              </label>
              <select
                id="producto-unidad"
                value={UNIDADES_COMUNES.includes(unidadMedida.toUpperCase()) ? unidadMedida.toUpperCase() : 'UNIDAD'}
                onChange={(e) => setUnidadMedida(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-3 text-sm"
              >
                {UNIDADES_COMUNES.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="producto-stock-minimo"
                className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]"
              >
                Stock mínimo de alerta *
              </label>
              <input
                id="producto-stock-minimo"
                type="number"
                min={0}
                step="0.001"
                required
                value={stockMinimo}
                onChange={(e) => setStockMinimo(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-3 text-sm tabular-nums"
              />
            </div>

            {!esEdicion && (
              <div>
                <label
                  htmlFor="producto-stock-fisico"
                  className="block text-xs font-semibold text-[var(--color-tinta-secundaria)]"
                >
                  Stock físico inicial *
                </label>
                <input
                  id="producto-stock-fisico"
                  type="number"
                  min={0}
                  step="0.001"
                  required
                  value={stockFisico}
                  onChange={(e) => setStockFisico(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-[var(--borde-control)] bg-[var(--color-inset)] px-3 text-sm tabular-nums"
                />
              </div>
            )}

            <div className="flex items-center gap-2 pt-5">
              <input
                id="esCriticoProducto"
                type="checkbox"
                checked={esCritico}
                onChange={(e) => setEsCritico(e.target.checked)}
                className="h-4 w-4 accent-clinica-600"
              />
              <label
                htmlFor="esCriticoProducto"
                className="text-xs font-medium text-[var(--color-tinta-secundaria)]"
              >
                Marcar como insumo crítico
              </label>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
            >
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onCerrar}
              disabled={guardando}
              className="btn-tactil rounded-lg border border-[var(--borde-control)] px-4 py-2 text-xs font-semibold text-[var(--color-tinta-secundaria)] hover:bg-[var(--color-inset)]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardando}
              className="btn-tactil rounded-lg bg-clinica-600 px-4 py-2 text-xs font-semibold text-white hover:bg-clinica-700 disabled:opacity-50"
            >
              {guardando
                ? 'Guardando...'
                : esEdicion
                  ? 'Guardar cambios'
                  : 'Crear producto'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
