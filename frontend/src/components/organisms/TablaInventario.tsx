import { ClipboardList, PackagePlus, Pencil, Trash2 } from 'lucide-react';
import type { Insumo } from '../../types/inventario';
import SemaforoStock from '../atoms/SemaforoStock';

interface Props {
  insumos: Insumo[];
  onReponer?: (insumo: Insumo) => void;
  onEditar?: (insumo: Insumo) => void;
  onEliminar?: (insumo: Insumo) => void;
}

/**
 * Organismo: inventario de insumos críticos y productos de la clínica.
 * Soporta reposición de stock, edición de ficha y baja segura según permisos.
 */
export default function TablaInventario({
  insumos,
  onReponer,
  onEditar,
  onEliminar,
}: Props) {
  const tieneAcciones = Boolean(onReponer || onEditar || onEliminar);

  const acciones = (insumo: Insumo) => (
    <div className="inline-flex items-center gap-1.5">
      {onReponer && (
        <button
          type="button"
          onClick={() => onReponer(insumo)}
          className="btn-tactil inline-flex items-center gap-1.5 rounded-lg border border-clinica-500 px-2.5 py-1.5 text-xs font-semibold text-clinica-700 hover:bg-clinica-50"
        >
          <PackagePlus className="h-3.5 w-3.5" />
          Reponer
        </button>
      )}
      {onEditar && (
        <button
          type="button"
          onClick={() => onEditar(insumo)}
          aria-label={`Editar ${insumo.nombre}`}
          title="Editar producto"
          className="btn-tactil rounded-lg border border-[var(--borde-control)] p-1.5 text-[var(--color-tinta-secundaria)] hover:bg-[var(--color-inset)] hover:text-clinica-700"
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
      )}
      {onEliminar && (
        <button
          type="button"
          onClick={() => onEliminar(insumo)}
          aria-label={`Eliminar ${insumo.nombre}`}
          title="Eliminar producto"
          className="btn-tactil rounded-lg border border-[var(--borde-control)] p-1.5 text-[var(--color-tinta-secundaria)] hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );

  return (
    <>
      {/* Escritorio (md+): tabla */}
      <div className="hidden overflow-hidden rounded-xl border border-[var(--borde-sutil)] bg-[var(--color-superficie)] md:block">
        <table className="w-full text-left text-sm">
          <thead className="bg-[var(--color-inset)] text-xs uppercase tracking-wide text-[var(--color-tinta-terciaria)]">
            <tr>
              <th className="px-4 py-3">Insumo</th>
              <th className="px-4 py-3 text-right">Físico</th>
              <th className="px-4 py-3 text-right">Comprometido</th>
              <th className="px-4 py-3 text-right">Disponible real</th>
              <th className="px-4 py-3 text-right">Mínimo</th>
              <th className="px-4 py-3">Estado</th>
              {tieneAcciones && <th className="px-4 py-3 text-right">Acciones</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--borde-sutil)]">
            {insumos.map((i) => (
              <tr key={i.id} className={i.alertaReposicion ? 'bg-rose-50/40' : ''}>
                <td className="px-4 py-3">
                  <span className="font-medium text-[var(--color-tinta)]">{i.nombre}</span>
                  <span className="block font-mono text-[11px] text-[var(--color-tinta-terciaria)]">
                    {i.sku ? `${i.sku} · ` : ''}
                    {i.unidadMedida}
                    {i.categoria ? ` · ${i.categoria}` : ''}
                  </span>
                  {i.recetasVinculadas && i.recetasVinculadas.length > 0 && (
                    <span
                      title={`En recetas: ${i.recetasVinculadas.map((r) => r.servicioNombre).join(', ')}`}
                      className="mt-1 inline-flex items-center gap-1 rounded-md bg-clinica-50 px-1.5 py-0.5 text-[11px] font-medium text-clinica-700 ring-1 ring-clinica-200/70"
                    >
                      <ClipboardList className="h-3 w-3" />
                      En {i.recetasVinculadas.length}{' '}
                      {i.recetasVinculadas.length === 1 ? 'receta' : 'recetas'}
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-right tabular-nums">{i.stockFisico}</td>
                <td className="px-4 py-3 text-right tabular-nums text-[var(--color-tinta-terciaria)]">
                  {i.stockComprometido}
                </td>
                <td
                  data-campo="disponible"
                  className="px-4 py-3 text-right font-semibold tabular-nums text-[var(--color-tinta)]"
                >
                  {i.stockDisponibleReal}
                </td>
                <td className="px-4 py-3 text-right tabular-nums text-[var(--color-tinta-terciaria)]">
                  {i.stockMinimo}
                </td>
                <td className="px-4 py-3">
                  <SemaforoStock insumo={i} />
                </td>
                {tieneAcciones && <td className="px-4 py-3 text-right">{acciones(i)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Celular: tarjetas */}
      <ul className="space-y-3 md:hidden">
        {insumos.map((i) => (
          <li
            key={i.id}
            className="rounded-xl border border-[var(--borde-sutil)] bg-[var(--color-superficie)] p-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-medium text-[var(--color-tinta)]">{i.nombre}</p>
                <p className="font-mono text-xs text-[var(--color-tinta-terciaria)]">
                  {i.sku ? `${i.sku} · ` : ''}
                  {i.unidadMedida}
                </p>
                {i.recetasVinculadas && i.recetasVinculadas.length > 0 && (
                  <span
                    title={`En recetas: ${i.recetasVinculadas.map((r) => r.servicioNombre).join(', ')}`}
                    className="mt-1 inline-flex items-center gap-1 rounded-md bg-clinica-50 px-1.5 py-0.5 text-[11px] font-medium text-clinica-700 ring-1 ring-clinica-200/70"
                  >
                    <ClipboardList className="h-3 w-3" />
                    En {i.recetasVinculadas.length}{' '}
                    {i.recetasVinculadas.length === 1 ? 'receta' : 'recetas'}
                  </span>
                )}
              </div>
              <SemaforoStock insumo={i} />
            </div>
            <dl className="mt-3 grid grid-cols-4 gap-2 text-center text-xs">
              <Dato etiqueta="Físico" valor={i.stockFisico} />
              <Dato etiqueta="Comprom." valor={i.stockComprometido} />
              <Dato etiqueta="Disponible" valor={i.stockDisponibleReal} destacado />
              <Dato etiqueta="Mínimo" valor={i.stockMinimo} />
            </dl>
            {tieneAcciones && <div className="mt-3">{acciones(i)}</div>}
          </li>
        ))}
      </ul>
    </>
  );
}

function Dato({
  etiqueta,
  valor,
  destacado,
}: {
  etiqueta: string;
  valor: number;
  destacado?: boolean;
}) {
  return (
    <div className="rounded-lg bg-[var(--color-inset)] py-1.5">
      <dt className="text-[var(--color-tinta-terciaria)]">{etiqueta}</dt>
      <dd
        className={`tabular-nums ${
          destacado
            ? 'font-semibold text-[var(--color-tinta)]'
            : 'text-[var(--color-tinta-secundaria)]'
        }`}
      >
        {valor}
      </dd>
    </div>
  );
}
