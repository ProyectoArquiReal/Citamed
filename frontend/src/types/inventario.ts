// Tipos del contexto `inventario` (v0.2.0), alineados 1:1 al contrato oficial
// (00 — Contexto Maestro §1.4) y al Lenguaje Ubicuo (01 — Convenciones DDD).

export interface Insumo {
  id: string;
  nombre: string;
  unidadMedida: string; // ej: CARTUCHO, KIT, CAJA, UNIDAD
  stockFisico: number; // unidades reales en bodega
  stockComprometido: number; // reservadas por citas RESERVADA de tipo PROCEDIMIENTO
  stockDisponibleReal: number; // stockFisico - stockComprometido (lo calcula el backend)
  stockMinimo: number;
  alertaReposicion: boolean; // true si stockDisponibleReal < stockMinimo (regla del backend)
}

// POST /api/insumos/:id/reponer
export interface ReponerInsumoRequest {
  cantidad: number;
  motivo: string;
}

// Receta de Procedimiento: insumos obligatorios y cantidades exactas por servicio.
export interface RecetaItem {
  insumoId: string;
  cantidadRequerida: number;
}

// GET/PUT /api/servicios/:id/receta
export interface RecetaProcedimiento {
  items: RecetaItem[];
}
