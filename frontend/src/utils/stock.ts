import type { Insumo } from "../types/inventario";

export type NivelStock = "CRITICO" | "BAJO" | "OK";

// Margen del amarillo: hasta 50 % por encima del mínimo (ej. mínimo 6 → amarillo de 6 a 9).
const MARGEN_STOCK_BAJO = 1.5;

// Semáforo de stock. El rojo NO se calcula en el frontend: se usa `alertaReposicion`
// que envía el backend (fuente de verdad del dominio `inventario`), para que la UI y la
// regla de Bloqueo Preventivo nunca discrepen. El amarillo es solo una ayuda visual.
export function nivelStock(insumo: Insumo): NivelStock {
  if (insumo.alertaReposicion) return "CRITICO";
  if (insumo.stockDisponibleReal <= insumo.stockMinimo * MARGEN_STOCK_BAJO) return "BAJO";
  return "OK";
}

export const NIVELES: Record<NivelStock, { etiqueta: string; punto: string; clases: string }> = {
  CRITICO: { etiqueta: "Reposición requerida", punto: "bg-rose-500", clases: "bg-rose-50 text-rose-700 ring-rose-200" },
  BAJO: { etiqueta: "Stock bajo", punto: "bg-amber-400", clases: "bg-amber-50 text-amber-700 ring-amber-200" },
  OK: { etiqueta: "Suficiente", punto: "bg-emerald-500", clases: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
};
