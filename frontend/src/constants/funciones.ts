// Funciones que se activan por versión.
// /inventario es de v0.2.0: su backend (ACM-19) aún no existe, así que en v0.1.0 se muestra "En construcción".
// Se activa con VITE_INVENTARIO=true (API real) o automáticamente en modo de datos de prueba.
export const INVENTARIO_HABILITADO =
  import.meta.env.VITE_INVENTARIO === 'true' || import.meta.env.VITE_USE_MOCKS === 'true';
