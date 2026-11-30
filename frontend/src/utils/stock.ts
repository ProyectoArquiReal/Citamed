import type { Insumo, RecetaItem } from "../types/inventario";

export type NivelStock = "CRITICO" | "BAJO" | "OK";
export type EstadoDisponibilidadReceta = "DISPONIBLE" | "INSUFICIENTE" | "NO_VERIFICADO";

export function evaluarDisponibilidadReceta(
  receta: RecetaItem[],
  insumos: Insumo[],
): EstadoDisponibilidadReceta {
  if (receta.length === 0) return "NO_VERIFICADO";

  const insumosPorId = new Map(insumos.map((insumo) => [insumo.id, insumo]));
  let stockSuficiente = true;

  for (const item of receta) {
    const insumo = insumosPorId.get(item.insumoId);
    if (
      !insumo ||
      !Number.isFinite(insumo.stockDisponibleReal) ||
      !Number.isFinite(item.cantidadRequerida) ||
      item.cantidadRequerida <= 0
    ) {
      return "NO_VERIFICADO";
    }

    if (insumo.stockDisponibleReal < item.cantidadRequerida) {
      stockSuficiente = false;
    }
  }

  return stockSuficiente ? "DISPONIBLE" : "INSUFICIENTE";
}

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
