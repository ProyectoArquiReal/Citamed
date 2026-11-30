import { Insumo, RecetaItem } from './insumo';

// Contrato de persistencia del contexto Inventario. Tx es un puerto genérico:
// el dominio no conoce PoolClient, PostgreSQL ni NestJS.
export interface RepositorioInventario<Tx = unknown> {
  listarInsumos(consultorioId: string): Promise<Insumo[]>;
  reponerInsumo(
    consultorioId: string,
    insumoId: string,
    cantidad: number,
    motivo: string,
  ): Promise<Insumo>;
  obtenerReceta(consultorioId: string, servicioId: string): Promise<RecetaItem[]>;
  configurarReceta(
    consultorioId: string,
    servicioId: string,
    items: RecetaItem[],
  ): Promise<RecetaItem[]>;

  reservarStockCita(
    transaccion: Tx,
    consultorioId: string,
    citaId: string,
    servicioId: string,
  ): Promise<void>;
  completarStockCita(
    transaccion: Tx,
    consultorioId: string,
    citaId: string,
  ): Promise<void>;
  liberarStockCita(
    transaccion: Tx,
    consultorioId: string,
    citaId: string,
  ): Promise<void>;
}
