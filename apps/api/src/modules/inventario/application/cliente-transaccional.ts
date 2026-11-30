export interface ResultadoConsulta<T> {
  rows: T[];
  rowCount: number | null;
}

// Puerto mínimo para que el inventario participe en la transacción de Cita
// sin acoplar los casos de uso al PoolClient de PostgreSQL.
export interface ClienteTransaccional {
  query<T extends Record<string, unknown> = Record<string, unknown>>(
    consulta: string,
    parametros?: unknown[],
  ): Promise<ResultadoConsulta<T>>;
}
