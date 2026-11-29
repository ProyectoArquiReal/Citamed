import type { Insumo } from "../../types/inventario";
import { NIVELES, nivelStock } from "../../utils/stock";

// Átomo: semáforo de stock (rojo = Reposición requerida, amarillo = bajo, verde = suficiente).
export default function SemaforoStock({ insumo }: { insumo: Insumo }) {
  const nivel = NIVELES[nivelStock(insumo)];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${nivel.clases}`}>
      <span className={`h-2 w-2 rounded-full ${nivel.punto}`} aria-hidden="true" />
      {nivel.etiqueta}
    </span>
  );
}
