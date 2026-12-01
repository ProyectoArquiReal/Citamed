import { api } from './api';
import type { ApiDataResponse, Servicio } from '../types/agenda';
import type { Insumo, RecetaItem, RecetaProcedimiento, ReponerInsumoRequest } from '../types/inventario';
import { insumosMock, recetasMock } from '../mocks/inventario';
import { SERVICIOS_MOCK } from '../mocks/agendaMock';
import { ErrorMock, USANDO_MOCKS, esperar, listarServicios } from './citasService';
import { esCantidadRecetaValida } from '../utils/stock';

// Servicio del contexto `inventario` (T3.5 - ACM-24). Mismo interruptor VITE_USE_MOCKS que /agenda:
// mientras el backend de inventario (ACM-19) no exista, se trabaja con datos de prueba del contrato.

// Textos propios de /inventario para mensajeDeError (los genéricos hablan de citas).
export const MENSAJES_INVENTARIO = {
  404: 'El servicio de inventario todavía no está disponible.',
  409: 'Otra persona modificó este registro. Actualiza el inventario.',
};

// Recalcula el saldo como lo hace el backend: Disponible Real = Físico − Comprometido.
function recalcular(insumo: Insumo): Insumo {
  const stockDisponibleReal = insumo.stockFisico - insumo.stockComprometido;
  return { ...insumo, stockDisponibleReal, alertaReposicion: stockDisponibleReal < insumo.stockMinimo };
}

// GET /api/insumos → { data: Insumo[] }
export async function listarInsumos(): Promise<Insumo[]> {
  if (USANDO_MOCKS) {
    await esperar(500);
    return insumosMock.map((i) => ({ ...i }));
  }
  const response = await api.get<ApiDataResponse<Insumo[]>>('/insumos');
  return response.data.data;
}

// POST /api/insumos/:id/reponer → { data: Insumo } (Stock Físico aumenta; el comprometido no cambia)
export async function reponerInsumo(id: string, payload: ReponerInsumoRequest): Promise<Insumo> {
  if (USANDO_MOCKS) {
    await esperar(700);
    // Misma validación que hará el backend (422 si la cantidad no es positiva).
    if (!Number.isInteger(payload.cantidad) || payload.cantidad <= 0) {
      throw new ErrorMock(422, 'La cantidad debe ser un número entero mayor a 0');
    }
    const indice = insumosMock.findIndex((i) => i.id === id);
    if (indice < 0) throw new ErrorMock(404, 'Insumo no encontrado');
    insumosMock[indice] = recalcular({
      ...insumosMock[indice],
      stockFisico: insumosMock[indice].stockFisico + payload.cantidad,
    });
    return { ...insumosMock[indice] };
  }
  const response = await api.post<ApiDataResponse<Insumo>>(
    `/insumos/${encodeURIComponent(id)}/reponer`,
    payload,
  );
  return response.data.data;
}

// Solo los servicios PROCEDIMIENTO tienen Receta: una VALORACION consume 0 insumos
// y nunca valida bodega (regla de negocio de "Documentación 100% no fake").
export async function listarProcedimientos(): Promise<Servicio[]> {
  const servicios = USANDO_MOCKS ? SERVICIOS_MOCK : await listarServicios();
  return servicios.filter((s) => s.tipo === 'PROCEDIMIENTO');
}

// GET /api/servicios/:id/receta → { items: RecetaItem[] }
export async function obtenerReceta(servicioId: string): Promise<RecetaItem[]> {
  if (USANDO_MOCKS) {
    await esperar(400);
    return (recetasMock[servicioId] ?? []).map((item) => ({ ...item }));
  }
  const response = await api.get<RecetaProcedimiento | ApiDataResponse<RecetaProcedimiento>>(
    `/servicios/${encodeURIComponent(servicioId)}/receta`,
  );
  // El contrato documenta { items }; se tolera también { data: { items } } por consistencia con el resto de la API.
  const cuerpo = 'data' in response.data ? response.data.data : response.data;
  return cuerpo.items;
}

// PUT /api/servicios/:id/receta  body: { items: RecetaItem[] }
export async function guardarReceta(servicioId: string, items: RecetaItem[]): Promise<RecetaItem[]> {
  if (USANDO_MOCKS) {
    await esperar(700);
    if (items.some((i) => !esCantidadRecetaValida(i.cantidadRequerida))) {
      throw new ErrorMock(422, 'Cada cantidad debe ser mayor a 0 y tener hasta 3 decimales');
    }
    recetasMock[servicioId] = items.map((i) => ({ ...i }));
    return items;
  }
  const body: RecetaProcedimiento = { items };
  await api.put(`/servicios/${encodeURIComponent(servicioId)}/receta`, body);
  return items;
}
