import { api } from './api';
import type { ApiDataResponse, Servicio } from '../types/agenda';
import type {
  ActualizarInsumoRequest,
  CrearInsumoRequest,
  Insumo,
  RecetaItem,
  RecetaProcedimiento,
  RecetaVinculada,
  ReponerInsumoRequest,
  ResumenReceta,
} from '../types/inventario';
import { insumosMock, recetasMock } from '../mocks/inventario';
import { SERVICIOS_MOCK } from '../mocks/agendaMock';
import { citasMock } from '../mocks/citas';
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

function obtenerRecetasVinculadasMock(insumoId: string): RecetaVinculada[] {
  const vinculadas: RecetaVinculada[] = [];
  for (const [servicioId, items] of Object.entries(recetasMock)) {
    if (items.some((item) => item.insumoId === insumoId)) {
      const servicio = SERVICIOS_MOCK.find((s) => s.id === servicioId);
      vinculadas.push({
        servicioId,
        servicioNombre: servicio?.nombre ?? servicioId,
      });
    }
  }
  return vinculadas;
}

// GET /api/insumos → { data: Insumo[] }
export async function listarInsumos(): Promise<Insumo[]> {
  if (USANDO_MOCKS) {
    await esperar(500);
    return insumosMock.map((i) => ({
      ...i,
      recetasVinculadas: obtenerRecetasVinculadasMock(i.id),
    }));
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
    return {
      ...insumosMock[indice],
      recetasVinculadas: obtenerRecetasVinculadasMock(id),
    };
  }
  const response = await api.post<ApiDataResponse<Insumo>>(
    `/insumos/${encodeURIComponent(id)}/reponer`,
    payload,
  );
  return response.data.data;
}

// POST /api/insumos → crea un nuevo producto en el inventario de la clínica.
export async function crearInsumo(payload: CrearInsumoRequest): Promise<Insumo> {
  if (USANDO_MOCKS) {
    await esperar(300);
    const nuevo = recalcular({
      id: crypto.randomUUID(),
      sku: payload.sku.trim().toUpperCase(),
      nombre: payload.nombre.trim(),
      categoria: (payload.categoria || 'GENERAL').trim().toUpperCase(),
      unidadMedida: payload.unidadMedida.trim().toUpperCase(),
      stockFisico: Number(payload.stockFisico),
      stockComprometido: 0,
      stockDisponibleReal: Number(payload.stockFisico),
      stockMinimo: Number(payload.stockMinimo),
      alertaReposicion: false,
      esCritico: payload.esCritico ?? true,
      recetasVinculadas: [],
    });
    insumosMock.push(nuevo);
    return { ...nuevo };
  }
  const response = await api.post<ApiDataResponse<Insumo>>('/insumos', payload);
  return response.data.data;
}

// PATCH /api/insumos/:id → edita datos del producto (nombre, unidad, stock mínimo, categoría).
export async function actualizarInsumo(
  id: string,
  payload: ActualizarInsumoRequest,
): Promise<Insumo> {
  if (USANDO_MOCKS) {
    await esperar(300);
    const indice = insumosMock.findIndex((i) => i.id === id);
    if (indice < 0) throw new ErrorMock(404, 'Insumo no encontrado');
    insumosMock[indice] = recalcular({
      ...insumosMock[indice],
      ...payload,
    });
    return {
      ...insumosMock[indice],
      recetasVinculadas: obtenerRecetasVinculadasMock(id),
    };
  }
  const response = await api.patch<ApiDataResponse<Insumo>>(
    `/insumos/${encodeURIComponent(id)}`,
    payload,
  );
  return response.data.data;
}

// DELETE /api/insumos/:id → desactiva un producto si no tiene stock comprometido ni participa en recetas.
export async function eliminarInsumo(id: string): Promise<{ id: string }> {
  if (USANDO_MOCKS) {
    await esperar(300);
    const indice = insumosMock.findIndex((i) => i.id === id);
    if (indice < 0) throw new ErrorMock(404, 'Insumo no encontrado');
    if (insumosMock[indice].stockComprometido > 0) {
      throw new ErrorMock(409, 'No se puede eliminar un insumo con stock comprometido.');
    }
    const vinculadas = obtenerRecetasVinculadasMock(id);
    if (vinculadas.length > 0) {
      const nombres = vinculadas.map((r) => r.servicioNombre).join(', ');
      throw new ErrorMock(
        409,
        `No se puede eliminar este producto porque forma parte de la receta de: ${nombres}.`,
      );
    }
    insumosMock.splice(indice, 1);
    return { id };
  }
  const response = await api.delete<ApiDataResponse<{ id: string }>>(
    `/insumos/${encodeURIComponent(id)}`,
  );
  return response.data.data;
}

// Solo los servicios PROCEDIMIENTO tienen Receta: una VALORACION consume 0 insumos
// y nunca valida bodega (regla de negocio de "Documentación 100% no fake").
export async function listarProcedimientos(): Promise<Servicio[]> {
  const servicios = USANDO_MOCKS ? SERVICIOS_MOCK : await listarServicios();
  return servicios.filter((s) => s.tipo === 'PROCEDIMIENTO');
}

// GET /api/recetas → { data: ResumenReceta[] }
export async function listarRecetas(): Promise<ResumenReceta[]> {
  if (USANDO_MOCKS) {
    await esperar(400);
    return SERVICIOS_MOCK.filter((s) => s.tipo === 'PROCEDIMIENTO').map((s) => ({
      servicioId: s.id,
      servicioCodigo: s.codigo,
      servicioNombre: s.nombre,
      servicioActivo: true,
      citasReservadas: citasMock.filter(
        (c) => c.estado === 'RESERVADA' && c.servicio.id === s.id,
      ).length,
      items: (recetasMock[s.id] ?? []).map((item) => ({ ...item })),
    }));
  }
  const response = await api.get<ApiDataResponse<ResumenReceta[]>>('/recetas');
  return response.data.data;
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
    if (items.length === 0) {
      throw new ErrorMock(422, 'La receta debe incluir al menos un insumo.');
    }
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

// DELETE /api/servicios/:id/receta → elimina la receta si el procedimiento está inactivo y sin citas reservadas.
export async function eliminarReceta(servicioId: string): Promise<void> {
  if (USANDO_MOCKS) {
    await esperar(400);
    const items = recetasMock[servicioId] ?? [];
    if (items.length === 0) {
      throw new ErrorMock(404, 'El procedimiento no tiene una receta configurada.');
    }
    const citasReservadas = citasMock.filter(
      (c) => c.estado === 'RESERVADA' && c.servicio.id === servicioId,
    ).length;
    if (citasReservadas > 0) {
      throw new ErrorMock(
        409,
        `No se puede eliminar la receta porque tiene ${citasReservadas} cita(s) reservada(s) activa(s).`,
      );
    }
    delete recetasMock[servicioId];
    return;
  }
  await api.delete(`/servicios/${encodeURIComponent(servicioId)}/receta`);
}
