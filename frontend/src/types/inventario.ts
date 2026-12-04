// Tipos del contexto `inventario` (v0.2.0 + CRUD de productos en Citamed Studio).

export interface Insumo {
  id: string;
  sku?: string;
  nombre: string;
  categoria?: string;
  unidadMedida: string; // ej: CARTUCHO, KIT, CAJA, UNIDAD
  stockFisico: number; // unidades reales en bodega
  stockComprometido: number; // reservadas por citas RESERVADA de tipo PROCEDIMIENTO
  stockDisponibleReal: number; // stockFisico - stockComprometido (lo calcula el backend)
  stockMinimo: number;
  alertaReposicion: boolean; // true si stockDisponibleReal < stockMinimo (regla del backend)
  esCritico?: boolean;
}

export interface CrearInsumoRequest {
  sku: string;
  nombre: string;
  categoria?: string;
  unidadMedida: string;
  stockFisico: number;
  stockMinimo: number;
  esCritico?: boolean;
}

export interface ActualizarInsumoRequest {
  nombre?: string;
  categoria?: string;
  unidadMedida?: string;
  stockMinimo?: number;
  esCritico?: boolean;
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
