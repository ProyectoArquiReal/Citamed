export interface Insumo {
  id: string;
  nombre: string;
  unidadMedida: string;
  stockFisico: number;
  stockComprometido: number;
  stockDisponibleReal: number;
  stockMinimo: number;
  alertaReposicion: boolean;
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
