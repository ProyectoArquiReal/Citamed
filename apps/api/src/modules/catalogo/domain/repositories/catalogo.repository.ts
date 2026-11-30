import { Especialista } from '../entities/especialista';
import { Servicio } from '../entities/servicio';

export interface CatalogoRepository {
  listarServiciosActivos(consultorioId: string): Promise<Servicio[]>;
  listarEspecialistasActivos(consultorioId: string): Promise<Especialista[]>;
}

export const CATALOGO_REPOSITORY = Symbol('CATALOGO_REPOSITORY');
