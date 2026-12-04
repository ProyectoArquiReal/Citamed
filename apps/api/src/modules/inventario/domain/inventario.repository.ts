import {
  DatosActualizarInsumo,
  DatosCrearInsumo,
  Insumo,
  RecetaItem,
  ResumenReceta,
} from './insumo';

// Contrato de persistencia del contexto Inventario. Tx es un puerto genérico:
// el dominio no conoce PoolClient, PostgreSQL ni NestJS.
export interface RepositorioInventario<Tx = unknown> {
  listarInsumos(consultorioId: string): Promise<Insumo[]>;
  crearInsumo?(consultorioId: string, datos: DatosCrearInsumo): Promise<Insumo>;
  actualizarInsumo?(
    consultorioId: string,
    insumoId: string,
    datos: DatosActualizarInsumo,
  ): Promise<Insumo>;
  eliminarInsumo?(consultorioId: string, insumoId: string): Promise<{ id: string }>;
  reponerInsumo(
    consultorioId: string,
    insumoId: string,
    cantidad: number,
    motivo: string,
  ): Promise<Insumo>;
  obtenerReceta(consultorioId: string, servicioId: string): Promise<RecetaItem[]>;
  listarRecetas?(consultorioId: string): Promise<ResumenReceta[]>;
  configurarReceta(
    consultorioId: string,
    servicioId: string,
    items: RecetaItem[],
  ): Promise<RecetaItem[]>;
  eliminarReceta?(
    consultorioId: string,
    servicioId: string,
  ): Promise<{ servicioId: string }>;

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
