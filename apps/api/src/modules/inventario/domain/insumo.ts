export interface RecetaVinculada {
  servicioId: string;
  servicioNombre: string;
}

export interface Insumo {
  id: string;
  sku?: string;
  nombre: string;
  categoria?: string;
  unidadMedida: string;
  stockFisico: number;
  stockComprometido: number;
  stockDisponibleReal: number;
  stockMinimo: number;
  alertaReposicion: boolean;
  esCritico?: boolean;
  recetasVinculadas?: RecetaVinculada[];
}

export interface DatosCrearInsumo {
  sku: string;
  nombre: string;
  categoria: string;
  unidadMedida: string;
  stockFisico: number;
  stockMinimo: number;
  esCritico: boolean;
}

export interface DatosActualizarInsumo {
  nombre?: string;
  categoria?: string;
  unidadMedida?: string;
  stockMinimo?: number;
  esCritico?: boolean;
}

export interface RecetaItem {
  insumoId: string;
  cantidadRequerida: number;
}

export interface ResumenReceta {
  servicioId: string;
  servicioCodigo: string;
  servicioNombre: string;
  servicioActivo: boolean;
  citasReservadas: number;
  items: RecetaItem[];
}

export interface InsumoInsuficiente {
  insumoId: string;
  nombre: string;
  cantidadRequerida: number;
  stockDisponibleReal: number;
}

export function stockDisponibleReal(
  stockFisico: number,
  stockComprometido: number,
): number {
  return Number((stockFisico - stockComprometido).toFixed(3));
}

export function alertaReposicion(
  disponible: number,
  stockMinimo: number,
): boolean {
  return disponible < stockMinimo;
}
