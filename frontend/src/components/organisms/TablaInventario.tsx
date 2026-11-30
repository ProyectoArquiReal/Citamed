import { PackagePlus } from "lucide-react";
import type { Insumo } from "../../types/inventario";
import SemaforoStock from "../atoms/SemaforoStock";

interface Props {
  insumos: Insumo[];
  // Si es undefined (rol RECEPCION) la tabla es solo de consulta: no se muestra "Reponer".
  onReponer?: (insumo: Insumo) => void;
}

// Organismo: inventario de insumos críticos. Tabla en escritorio y tarjetas en celular,
// con los mismos átomos (sin duplicar la lógica del semáforo).
export default function TablaInventario({ insumos, onReponer }: Props) {
  // Función (no componente anidado) para no recrear el componente en cada render.
  const botonReponer = (insumo: Insumo) =>
    onReponer ? (
      <button
        onClick={() => onReponer(insumo)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-clinica-500 px-3 py-1.5 text-xs font-medium text-clinica-700 hover:bg-clinica-50"
      >
        <PackagePlus className="h-3.5 w-3.5" />
        Reponer
      </button>
    ) : null;

  return (
    <>
      {/* Escritorio (md+): tabla */}
      <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm md:block">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Insumo</th>
              <th className="px-4 py-3 text-right">Físico</th>
              <th className="px-4 py-3 text-right">Comprometido</th>
              <th className="px-4 py-3 text-right">Disponible real</th>
              <th className="px-4 py-3 text-right">Mínimo</th>
              <th className="px-4 py-3">Estado</th>
              {onReponer && <th className="px-4 py-3" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {insumos.map((i) => (
              <tr key={i.id} className={i.alertaReposicion ? "bg-rose-50/40" : ""}>
                <td className="px-4 py-3">
                  <span className="font-medium text-slate-900">{i.nombre}</span>
                  <span className="block text-xs text-slate-400">{i.unidadMedida}</span>
                </td>
                <td className="px-4 py-3 text-right tabular-nums">{i.stockFisico}</td>
                <td className="px-4 py-3 text-right tabular-nums text-slate-500">{i.stockComprometido}</td>
                {/* data-campo: selector estable para las pruebas E2E (ACM-26) */}
                <td data-campo="disponible" className="px-4 py-3 text-right font-semibold tabular-nums text-slate-900">{i.stockDisponibleReal}</td>
                <td className="px-4 py-3 text-right tabular-nums text-slate-500">{i.stockMinimo}</td>
                <td className="px-4 py-3">
                  <SemaforoStock insumo={i} />
                </td>
                {onReponer && (
                  <td className="px-4 py-3 text-right">
                    {botonReponer(i)}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Celular: tarjetas */}
      <ul className="space-y-3 md:hidden">
        {insumos.map((i) => (
          <li key={i.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-medium text-slate-900">{i.nombre}</p>
                <p className="text-xs text-slate-400">{i.unidadMedida}</p>
              </div>
              <SemaforoStock insumo={i} />
            </div>
            <dl className="mt-3 grid grid-cols-4 gap-2 text-center text-xs">
              <Dato etiqueta="Físico" valor={i.stockFisico} />
              <Dato etiqueta="Comprom." valor={i.stockComprometido} />
              <Dato etiqueta="Disponible" valor={i.stockDisponibleReal} destacado />
              <Dato etiqueta="Mínimo" valor={i.stockMinimo} />
            </dl>
            {onReponer && (
              <div className="mt-3">
                {botonReponer(i)}
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

function Dato({ etiqueta, valor, destacado }: { etiqueta: string; valor: number; destacado?: boolean }) {
  return (
    <div className="rounded-lg bg-slate-50 py-1.5">
      <dt className="text-slate-500">{etiqueta}</dt>
      <dd className={`tabular-nums ${destacado ? "font-semibold text-slate-900" : "text-slate-700"}`}>{valor}</dd>
    </div>
  );
}
