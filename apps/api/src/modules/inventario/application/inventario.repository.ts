import { ClienteTransaccional } from './cliente-transaccional';
import { RepositorioInventario } from '../domain/inventario.repository';

export interface InventarioRepository
  extends RepositorioInventario<ClienteTransaccional> {}
