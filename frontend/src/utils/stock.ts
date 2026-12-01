import type { Insumo } from "../types/inventario";
import type { RecetaItem } from "../types/inventario";

export type NivelStock = "CRITICO" | "BAJO" | "OK";
export type EstadoDisponibilidadReceta =
  | "SIN_INSUMOS"
  | "DISPONIBLE"
  | "INSUFICIENTE"
  | "NO_VERIFICADO";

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

// Cantidad válida en una receta: positiva y con hasta 3 decimales (ej. 0.3 g de sellador).
// Mismo criterio que la API (RecetaItemDto) y la BD (NUMERIC(12,3)).
const MAX_DECIMALES_RECETA = 3;
export function esCantidadRecetaValida(cantidad: number): boolean {
  return (
    Number.isFinite(cantidad) &&
    cantidad > 0 &&
    Number(cantidad.toFixed(MAX_DECIMALES_RECETA)) === cantidad
  );
}

export function evaluarDisponibilidadReceta(
  receta: RecetaItem[],
  insumos: Insumo[],
): EstadoDisponibilidadReceta {
  if (receta.length === 0) return "SIN_INSUMOS";

  const insumosPorId = new Map(insumos.map((insumo) => [insumo.id, insumo]));
  for (const item of receta) {
    const insumo = insumosPorId.get(item.insumoId);
    if (!insumo || !esCantidadRecetaValida(item.cantidadRequerida)) {
      return "NO_VERIFICADO";
    }
    if (insumo.stockDisponibleReal < item.cantidadRequerida) return "INSUFICIENTE";
  }

  return "DISPONIBLE";
}

// Pluraliza unidades de medida comunes en español para mantener concordancia gramatical en la UI
// (ej. "12 cartuchos" en lugar de "12 cartucho"); conserva abreviaturas invariables como ml y g.
const UNIDADES_INVARIABLES = new Set(["ml", "g", "mg", "kg", "l"]);
const PLURALES_UNIDAD: Record<string, string> = {
  unidad: "unidades",
  kit: "kits",
  cartucho: "cartuchos",
  juego: "juegos",
  frasco: "frascos",
  caja: "cajas",
  paquete: "paquetes",
  jeringa: "jeringas",
};

export function formatearUnidadMedida(unidad: string, cantidad: number): string {
  const normalizada = unidad.trim().toLowerCase();
  if (cantidad === 1 || UNIDADES_INVARIABLES.has(normalizada)) return normalizada;
  return PLURALES_UNIDAD[normalizada] ?? `${normalizada}s`;
}

export const NIVELES: Record<NivelStock, { etiqueta: string; punto: string; clases: string }> = {
  CRITICO: { etiqueta: "Reposición requerida", punto: "bg-rose-500", clases: "bg-rose-50 text-rose-700 ring-rose-200" },
  BAJO: { etiqueta: "Stock bajo", punto: "bg-amber-400", clases: "bg-amber-50 text-amber-700 ring-amber-200" },
  OK: { etiqueta: "Suficiente", punto: "bg-emerald-500", clases: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
};
