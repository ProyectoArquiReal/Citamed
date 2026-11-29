import type { Insumo } from "../../types/inventario";
import { NIVELES, nivelStock } from "../../utils/stock";
import Contador from "../atoms/Contador";

// Molécula: totales del inventario por nivel del semáforo (reutiliza el átomo Contador de /agenda).
export default function ResumenInventario({ insumos }: { insumos: Insumo[] }) {
  const cuenta = (n: ReturnType<typeof nivelStock>) => insumos.filter((i) => nivelStock(i) === n).length;
  return (
    <div className="flex flex-wrap gap-2 text-sm">
      <Contador etiqueta="Insumos críticos" valor={insumos.length} clases="bg-white text-slate-700 ring-slate-200" />
      <Contador etiqueta={NIVELES.CRITICO.etiqueta} valor={cuenta("CRITICO")} clases={NIVELES.CRITICO.clases} />
      <Contador etiqueta={NIVELES.BAJO.etiqueta} valor={cuenta("BAJO")} clases={NIVELES.BAJO.clases} />
      <Contador etiqueta={NIVELES.OK.etiqueta} valor={cuenta("OK")} clases={NIVELES.OK.clases} />
    </div>
  );
}
