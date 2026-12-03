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
