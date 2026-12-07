import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import { createApp } from '../src/create-app';
import { DatabaseService } from '../src/shared/database/database.service';

const consultorioId = '01935a00-0000-7000-8000-000000000001';
const especialistaId = '01935a00-0000-7000-8000-000000000021';
const servicioEndodonciaId = '01935a00-0000-7000-8000-000000000033';
const servicioResinaId = '01935a00-0000-7000-8000-000000000034';
const servicioValoracionId = '01935a00-0000-7000-8000-000000000031';
const hipocloritoId = '01935a00-0000-7000-8000-000000000042';

let app: INestApplication;
let baseUrl: string;
let database: DatabaseService;

async function api<T>(
  path: string,
  token: string,
  init: RequestInit = {},
): Promise<{ status: number; body: T }> {
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${token}`,
      ...(init.body ? { 'content-type': 'application/json' } : {}),
      ...init.headers,
    },
  });
  const body = (await response.json()) as T;
  return { status: response.status, body };
}

async function tokenFor(email: string): Promise<string> {
  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: 'ClinicaDemo2026!' }),
  });
  expect(response.status).toBe(200);
  const body = (await response.json()) as { accessToken: string };
  expect(body.accessToken).toBeTruthy();
  return body.accessToken;
}

function siguienteDiaLaborable(): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + 10);
  while (date.getUTCDay() === 0 || date.getUTCDay() === 6) {
    date.setUTCDate(date.getUTCDate() + 1);
  }
  return `${date.toISOString().slice(0, 10)}T10:00:00-05:00`;
}

describe('inventario y recetas sobre PostgreSQL con RLS', () => {
  beforeAll(async () => {
    app = await createApp();
    await app.listen(0, '127.0.0.1');
    const address = app.getHttpServer().address() as { port: number };
    baseUrl = `http://127.0.0.1:${address.port}`;
    database = app.get(DatabaseService);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('sirve insumos y recetas, repone, reserva y consume stock al completar una cita', async () => {
    const recepcionToken = await tokenFor('recepcion@sonrisaintegral.ec');
    const bodegaToken = await tokenFor('bodega@sonrisaintegral.ec');

    const estadoPersistencia = await database.withTenantTx(
      consultorioId,
      async (client) => {
        const result = await client.query<{
          insumos: string;
          recetas: string;
          insumosConStockInicial: string;
          recetasValoracion: string;
          rlsForzado: boolean;
          agendaAppOmiteRls: boolean;
        }>(
        `SELECT
           (SELECT COUNT(*) FROM insumos)::text AS insumos,
           (SELECT COUNT(*) FROM receta_items)::text AS recetas,
           (SELECT COUNT(*) FROM insumos
            WHERE stock_fisico > 0 AND stock_comprometido = 0)::text AS "insumosConStockInicial",
           (SELECT COUNT(*) FROM receta_items r
            JOIN servicios s ON s.consultorio_id = r.consultorio_id AND s.id = r.servicio_id
            WHERE s.tipo = 'VALORACION')::text AS "recetasValoracion",
           (SELECT BOOL_AND(relforcerowsecurity)
            FROM pg_class
            WHERE oid IN ('insumos'::regclass, 'receta_items'::regclass)) AS "rlsForzado",
           (SELECT rolbypassrls FROM pg_roles WHERE rolname = current_user) AS "agendaAppOmiteRls"`,
        );
        return result.rows[0];
      },
    );
    expect(Number(estadoPersistencia.insumos)).toBe(14);
    expect(Number(estadoPersistencia.recetas)).toBe(14);
    expect(Number(estadoPersistencia.insumosConStockInicial)).toBe(8);
    expect(Number(estadoPersistencia.recetasValoracion)).toBe(0);
    expect(estadoPersistencia.rlsForzado).toBe(true);
    expect(estadoPersistencia.agendaAppOmiteRls).toBe(false);

    const insumosResponse = await api<{
      data: Array<{
        id: string;
        stockFisico: number;
        stockComprometido: number;
        stockDisponibleReal: number;
        stockMinimo: number;
        alertaReposicion: boolean;
      }>;
    }>('/api/insumos', recepcionToken);
    expect(insumosResponse.status).toBe(200);
    expect(insumosResponse.body.data).toHaveLength(14);

    const recetasResponse = await api<{ data: unknown[] }>(
      '/api/recetas',
      recepcionToken,
    );
    expect(recetasResponse.status).toBe(200);
    expect(Array.isArray(recetasResponse.body.data)).toBe(true);

    const hipoclorito = insumosResponse.body.data.find(
      (item) => item.id === hipocloritoId,
    );
    expect(hipoclorito).toBeDefined();
    expect(typeof hipoclorito?.stockFisico).toBe('number');
    expect(typeof hipoclorito?.stockComprometido).toBe('number');
    expect(typeof hipoclorito?.stockDisponibleReal).toBe('number');
    expect(typeof hipoclorito?.stockMinimo).toBe('number');
    expect(typeof hipoclorito?.alertaReposicion).toBe('boolean');

    const endodoncia = await api<{
      items: Array<{ insumoId: string; cantidadRequerida: number }>;
    }>(`/api/servicios/${servicioEndodonciaId}/receta`, recepcionToken);
    const resina = await api<{
      items: Array<{ insumoId: string; cantidadRequerida: number }>;
    }>(`/api/servicios/${servicioResinaId}/receta`, recepcionToken);
    expect(endodoncia.status).toBe(200);
    expect(endodoncia.body.items).toHaveLength(4);
    expect(resina.status).toBe(200);
    expect(resina.body.items).toHaveLength(4);

    const valoracion = await api<{ code: string }>(
      `/api/servicios/${servicioValoracionId}/receta`,
      recepcionToken,
    );
    expect(valoracion.status).toBe(400);
    expect(valoracion.body.code).toBe('RECETA_NO_APLICA');

    const stockAntesReposicion = hipoclorito?.stockFisico ?? 0;
    const reposicion = await api<{
      data: { stockFisico: number; stockDisponibleReal: number };
    }>(`/api/insumos/${hipocloritoId}/reponer`, bodegaToken, {
      method: 'POST',
      body: JSON.stringify({ cantidad: 5, motivo: 'Prueba de integración' }),
    });
    expect(reposicion.status).toBe(200);
    expect(reposicion.body.data.stockFisico).toBe(stockAntesReposicion + 5);
    expect(reposicion.body.data.stockDisponibleReal).toBe(
      reposicion.body.data.stockFisico,
    );

    const actualizarReceta = await api<{
      items: Array<{ insumoId: string; cantidadRequerida: number }>;
    }>(`/api/servicios/${servicioEndodonciaId}/receta`, bodegaToken, {
      method: 'PUT',
      body: JSON.stringify({ items: endodoncia.body.items }),
    });
    expect(actualizarReceta.status).toBe(200);
    expect(actualizarReceta.body.items).toEqual(endodoncia.body.items);

    const cita = await api<{
      data: {
        id: string;
        codigo: string;
        servicio: { id: string; nombre: string };
        especialista: { id: string; nombreCompleto: string };
      };
    }>('/api/citas', recepcionToken, {
      method: 'POST',
      body: JSON.stringify({
        especialistaId,
        servicioId: servicioEndodonciaId,
        pacienteNombre: 'Paciente Integración Inventario',
        pacienteDocumento: 'INT-INV-0001',
        pacienteTelefono: '0990000000',
        fechaInicio: siguienteDiaLaborable(),
      }),
    });
    expect(cita.status).toBe(201);
    expect(cita.body.data.codigo).toMatch(/^CITA-/);
    expect(cita.body.data.servicio.id).toBe(servicioEndodonciaId);
    expect(cita.body.data.especialista.id).toBe(especialistaId);

    const dosisHipoclorito = endodoncia.body.items.find(
      (item) => item.insumoId === hipocloritoId,
    )?.cantidadRequerida;
    expect(dosisHipoclorito).toBeDefined();
    const trasReserva = await api<{
      data: Array<{ id: string; stockComprometido: number }>;
    }>('/api/insumos', recepcionToken);
    expect(
      trasReserva.body.data.find((item) => item.id === hipocloritoId)
        ?.stockComprometido,
    ).toBe(dosisHipoclorito);

    const reservaYMovimientos = await database.withTenantTx(
      consultorioId,
      async (client) => {
        const result = await client.query<{
          reservas: string;
          movimientos: string;
        }>(
          `SELECT
             (SELECT COUNT(*) FROM cita_insumo_reservas
              WHERE cita_id = $1 AND estado = 'COMPROMETIDO')::text AS reservas,
             (SELECT COUNT(*) FROM movimientos_insumo
              WHERE cita_id = $1 AND tipo = 'COMPROMISO')::text AS movimientos`,
          [cita.body.data.id],
        );
        return result.rows[0];
      },
    );
    expect(Number(reservaYMovimientos.reservas)).toBe(4);
    expect(Number(reservaYMovimientos.movimientos)).toBe(4);

    const completar = await api<{ data: { estado: string } }>(
      `/api/citas/${cita.body.data.id}/estado`,
      recepcionToken,
      { method: 'PATCH', body: JSON.stringify({ estado: 'COMPLETADA' }) },
    );
    expect(completar.status).toBe(200);
    expect(completar.body.data.estado).toBe('COMPLETADA');

    const trasConsumo = await api<{
      data: Array<{ id: string; stockFisico: number; stockComprometido: number }>;
    }>('/api/insumos', recepcionToken);
    const hipocloritoTrasConsumo = trasConsumo.body.data.find(
      (item) => item.id === hipocloritoId,
    );
    expect(hipocloritoTrasConsumo?.stockFisico).toBe(
      stockAntesReposicion + 5 - (dosisHipoclorito ?? 0),
    );
    expect(hipocloritoTrasConsumo?.stockComprometido).toBe(0);

    const estadoFinal = await database.withTenantTx(consultorioId, async (client) => {
      const result = await client.query<{ consumidas: string; movimientos: string }>(
        `SELECT
           (SELECT COUNT(*) FROM cita_insumo_reservas
            WHERE cita_id = $1 AND estado = 'CONSUMIDO')::text AS consumidas,
           (SELECT COUNT(*) FROM movimientos_insumo
            WHERE cita_id = $1 AND tipo = 'CONSUMO')::text AS movimientos`,
        [cita.body.data.id],
      );
      return result.rows[0];
    });
    expect(Number(estadoFinal.consumidas)).toBe(4);
    expect(Number(estadoFinal.movimientos)).toBe(4);
  });
});
