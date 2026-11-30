export interface EstadoApiRepository {
  consultarHoraActualBaseDatos(): Promise<Date>;
}

export const ESTADO_API_REPOSITORY = Symbol('ESTADO_API_REPOSITORY');
