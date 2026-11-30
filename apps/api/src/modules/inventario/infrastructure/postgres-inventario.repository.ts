import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { PoolClient } from 'pg';
import { DatabaseService } from '../../../shared/database/database.service';
import {
  alertaReposicion,
  Insumo,
  InsumoInsuficiente,
  RecetaItem,
  stockDisponibleReal,
} from '../domain/insumo';
import {
  RecetaProcedimientoVaciaError,
  ReservaStockCitaNoEncontradaError,
  StockCitaInconsistenteError,
  StockInsuficienteError,
} from '../domain/errores-inventario';
import { ClienteTransaccional } from '../application/cliente-transaccional';
import { InventarioRepository } from '../application/inventario.repository';

interface InsumoDbRow extends Record<string, unknown> {
  id: string;
  nombre: string;
  unidadMedida: string;
  stockFisico: number | string;
  stockComprometido: number | string;
  stockMinimo: number | string;
}

interface RecetaStockDbRow extends Record<string, unknown> {
  insumoId: string;
  nombre: string;
  cantidadRequerida: number | string;
  stockFisico: number | string;
  stockComprometido: number | string;
  activo: boolean;
}

interface ReservaStockDbRow extends Record<string, unknown> {
  id: string;
  insumoId: string;
  cantidad: number | string;
  stockFisico: number | string;
  stockComprometido: number | string;
}

function numero(valor: number | string): number {
  return Number(valor);
}

function presentarInsumo(row: InsumoDbRow): Insumo {
  const stockFisico = numero(row.stockFisico);
  const stockComprometido = numero(row.stockComprometido);
  const stockMinimo = numero(row.stockMinimo);
  const disponible = stockDisponibleReal(stockFisico, stockComprometido);

  return {
    id: row.id,
    nombre: row.nombre,
    unidadMedida: row.unidadMedida,
    stockFisico,
    stockComprometido,
    stockDisponibleReal: disponible,
    stockMinimo,
    alertaReposicion: alertaReposicion(disponible, stockMinimo),
  };
}

@Injectable()
export class PostgresInventarioRepository implements InventarioRepository {
  constructor(private readonly db: DatabaseService) {}

  async listarInsumos(consultorioId: string): Promise<Insumo[]> {
    return this.db.withTenantTx(consultorioId, async (client) => {
      const result = await client.query<InsumoDbRow>(
        `SELECT
           id,
           nombre,
           unidad_medida AS "unidadMedida",
           stock_fisico::FLOAT8 AS "stockFisico",
           stock_comprometido::FLOAT8 AS "stockComprometido",
           stock_minimo::FLOAT8 AS "stockMinimo"
         FROM insumos
         WHERE activo = TRUE
         ORDER BY es_critico DESC, nombre ASC`,
      );
      return result.rows.map(presentarInsumo);
    });
  }

  async reponerInsumo(
    consultorioId: string,
    insumoId: string,
    cantidad: number,
    motivo: string,
  ): Promise<Insumo> {
    return this.db.withTenantTx(consultorioId, async (client) => {
      const locked = await client.query<{ id: string }>(
        `SELECT id
         FROM insumos
         WHERE id = $1 AND activo = TRUE
         FOR UPDATE`,
        [insumoId],
      );
      if (!locked.rows[0]) {
        throw new NotFoundException({
          code: 'INSUMO_NOT_FOUND',
          message: 'El insumo no existe o está inactivo en este consultorio.',
        });
      }

      const updated = await client.query<InsumoDbRow>(
        `UPDATE insumos
         SET stock_fisico = stock_fisico + $2::numeric,
             version = version + 1
         WHERE id = $1 AND activo = TRUE
         RETURNING
           id,
           nombre,
           unidad_medida AS "unidadMedida",
           stock_fisico::FLOAT8 AS "stockFisico",
           stock_comprometido::FLOAT8 AS "stockComprometido",
           stock_minimo::FLOAT8 AS "stockMinimo"`,
        [insumoId, cantidad],
      );

      await client.query(
        `INSERT INTO movimientos_insumo (
           consultorio_id, insumo_id, tipo, cantidad, motivo
         ) VALUES ($1, $2, 'REPOSICION', $3::numeric, $4)`,
        [consultorioId, insumoId, cantidad, motivo.trim() || 'Reposición'],
      );
      return presentarInsumo(updated.rows[0]);
    });
  }

  async obtenerReceta(
    consultorioId: string,
    servicioId: string,
  ): Promise<RecetaItem[]> {
    return this.db.withTenantTx(consultorioId, async (client) => {
      await this.validarProcedimiento(client, servicioId);
      const result = await client.query<{
        insumoId: string;
        cantidadRequerida: number | string;
      }>(
        `SELECT
           insumo_id AS "insumoId",
           cantidad_requerida::FLOAT8 AS "cantidadRequerida"
         FROM receta_items
         WHERE servicio_id = $1
         ORDER BY insumo_id ASC`,
        [servicioId],
      );
      return result.rows.map((row) => ({
        insumoId: row.insumoId,
        cantidadRequerida: numero(row.cantidadRequerida),
      }));
    });
  }

  async configurarReceta(
    consultorioId: string,
    servicioId: string,
    items: RecetaItem[],
  ): Promise<RecetaItem[]> {
    return this.db.withTenantTx(consultorioId, async (client) => {
      await this.validarProcedimiento(client, servicioId, true);

      const insumoIds = items.map((item) => item.insumoId);
      if (new Set(insumoIds).size !== insumoIds.length) {
        throw new BadRequestException({
          code: 'DUPLICATE_RECIPE_ITEM',
          message: 'Un insumo no puede repetirse dentro de la receta.',
        });
      }

      if (insumoIds.length > 0) {
        const insumosActivos = await client.query<{ id: string }>(
          `SELECT id
           FROM insumos
           WHERE id = ANY($1::uuid[]) AND activo = TRUE
           ORDER BY id
           FOR KEY SHARE`,
          [insumoIds],
        );
        if (insumosActivos.rowCount !== insumoIds.length) {
          throw new NotFoundException({
            code: 'RECIPE_SUPPLY_NOT_FOUND',
            message: 'Uno o más insumos no existen o están inactivos en este consultorio.',
          });
        }
      }

      await client.query('DELETE FROM receta_items WHERE servicio_id = $1', [
        servicioId,
      ]);
      if (items.length > 0) {
        await client.query(
          `INSERT INTO receta_items (
             consultorio_id, servicio_id, insumo_id, cantidad_requerida
           )
           SELECT $1, $2, linea.insumo_id, linea.cantidad_requerida
           FROM UNNEST($3::uuid[], $4::numeric[]) AS linea(insumo_id, cantidad_requerida)`,
          [
            consultorioId,
            servicioId,
            items.map((item) => item.insumoId),
            items.map((item) => item.cantidadRequerida),
          ],
        );
      }
      return items.map((item) => ({ ...item }));
    });
  }

  async reservarStockCita(
    cliente: ClienteTransaccional,
    consultorioId: string,
    citaId: string,
    servicioId: string,
  ): Promise<void> {
    const reservaExistente = await cliente.query<{ existe: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM cita_insumo_reservas
         WHERE consultorio_id = $1 AND cita_id = $2 AND estado = 'COMPROMETIDO'
       ) AS existe`,
      [consultorioId, citaId],
    );
    if (reservaExistente.rows[0]?.existe) return;

    const receta = await cliente.query<RecetaStockDbRow>(
      `SELECT
         i.id AS "insumoId",
         i.nombre,
         r.cantidad_requerida::FLOAT8 AS "cantidadRequerida",
         i.stock_fisico::FLOAT8 AS "stockFisico",
         i.stock_comprometido::FLOAT8 AS "stockComprometido",
         i.activo
       FROM receta_items r
       JOIN insumos i
         ON i.consultorio_id = r.consultorio_id
        AND i.id = r.insumo_id
       WHERE r.consultorio_id = $1 AND r.servicio_id = $2
       ORDER BY i.id ASC
       FOR UPDATE OF i`,
      [consultorioId, servicioId],
    );

    if (receta.rows.length === 0) throw new RecetaProcedimientoVaciaError();

    const faltantes: InsumoInsuficiente[] = receta.rows.flatMap((row) => {
      const cantidadRequerida = numero(row.cantidadRequerida);
      const disponible = row.activo
        ? stockDisponibleReal(
            numero(row.stockFisico),
            numero(row.stockComprometido),
          )
        : 0;
      return disponible < cantidadRequerida
        ? [
            {
              insumoId: row.insumoId,
              nombre: row.nombre,
              cantidadRequerida,
              stockDisponibleReal: disponible,
            },
          ]
        : [];
    });
    if (faltantes.length > 0) throw new StockInsuficienteError(faltantes);

    for (const row of receta.rows) {
      const cantidad = numero(row.cantidadRequerida);
      await cliente.query(
        `UPDATE insumos
         SET stock_comprometido = stock_comprometido + $3::numeric,
             version = version + 1
         WHERE consultorio_id = $1 AND id = $2 AND activo = TRUE`,
        [consultorioId, row.insumoId, cantidad],
      );
      await cliente.query(
        `INSERT INTO cita_insumo_reservas (
           consultorio_id, cita_id, insumo_id, cantidad, estado
         ) VALUES ($1, $2, $3, $4::numeric, 'COMPROMETIDO')`,
        [consultorioId, citaId, row.insumoId, cantidad],
      );
      await this.registrarMovimiento(
        cliente,
        consultorioId,
        citaId,
        row.insumoId,
        'COMPROMISO',
        cantidad,
      );
    }
  }

  async completarStockCita(
    cliente: ClienteTransaccional,
    consultorioId: string,
    citaId: string,
  ): Promise<void> {
    const reservas = await this.obtenerReservasActivas(
      cliente,
      consultorioId,
      citaId,
    );
    for (const reserva of reservas) {
      const cantidad = numero(reserva.cantidad);
      if (
        numero(reserva.stockFisico) < cantidad ||
        numero(reserva.stockComprometido) < cantidad
      ) {
        throw new StockCitaInconsistenteError(reserva.insumoId);
      }
      await cliente.query(
        `UPDATE insumos
         SET stock_fisico = stock_fisico - $3::numeric,
             stock_comprometido = stock_comprometido - $3::numeric,
             version = version + 1
         WHERE consultorio_id = $1 AND id = $2`,
        [consultorioId, reserva.insumoId, cantidad],
      );
      await cliente.query(
        `UPDATE cita_insumo_reservas
         SET estado = 'CONSUMIDO'
         WHERE id = $1 AND estado = 'COMPROMETIDO'`,
        [reserva.id],
      );
      await this.registrarMovimiento(
        cliente,
        consultorioId,
        citaId,
        reserva.insumoId,
        'CONSUMO',
        cantidad,
      );
    }
  }

  async liberarStockCita(
    cliente: ClienteTransaccional,
    consultorioId: string,
    citaId: string,
  ): Promise<void> {
    const reservas = await this.obtenerReservasActivas(
      cliente,
      consultorioId,
      citaId,
    );
    for (const reserva of reservas) {
      const cantidad = numero(reserva.cantidad);
      if (numero(reserva.stockComprometido) < cantidad) {
        throw new StockCitaInconsistenteError(reserva.insumoId);
      }
      await cliente.query(
        `UPDATE insumos
         SET stock_comprometido = stock_comprometido - $3::numeric,
             version = version + 1
         WHERE consultorio_id = $1 AND id = $2`,
        [consultorioId, reserva.insumoId, cantidad],
      );
      await cliente.query(
        `UPDATE cita_insumo_reservas
         SET estado = 'LIBERADO'
         WHERE id = $1 AND estado = 'COMPROMETIDO'`,
        [reserva.id],
      );
      await this.registrarMovimiento(
        cliente,
        consultorioId,
        citaId,
        reserva.insumoId,
        'LIBERACION',
        cantidad,
      );
    }
  }

  private async validarProcedimiento(
    client: PoolClient,
    servicioId: string,
    bloquear = false,
  ): Promise<void> {
    const result = await client.query<{ id: string; tipo: string; activo: boolean }>(
      `SELECT id, tipo, activo
       FROM servicios
       WHERE id = $1${bloquear ? ' FOR UPDATE' : ''}`,
      [servicioId],
    );
    const servicio = result.rows[0];
    if (!servicio || !servicio.activo) {
      throw new NotFoundException({
        code: 'SERVICIO_NOT_FOUND',
        message: 'El servicio no existe o está inactivo en este consultorio.',
      });
    }
    if (servicio.tipo !== 'PROCEDIMIENTO') {
      throw new BadRequestException({
        code: 'RECETA_NO_APLICA',
        message: 'Solo los servicios PROCEDIMIENTO tienen Receta de Procedimiento.',
      });
    }
  }

  private async obtenerReservasActivas(
    cliente: ClienteTransaccional,
    consultorioId: string,
    citaId: string,
  ): Promise<ReservaStockDbRow[]> {
    const result = await cliente.query<ReservaStockDbRow>(
      `SELECT
         r.id,
         r.insumo_id AS "insumoId",
         r.cantidad::FLOAT8 AS cantidad,
         i.stock_fisico::FLOAT8 AS "stockFisico",
         i.stock_comprometido::FLOAT8 AS "stockComprometido"
       FROM cita_insumo_reservas r
       JOIN insumos i
         ON i.consultorio_id = r.consultorio_id
        AND i.id = r.insumo_id
       WHERE r.consultorio_id = $1
         AND r.cita_id = $2
         AND r.estado = 'COMPROMETIDO'
       ORDER BY i.id ASC
       FOR UPDATE OF r, i`,
      [consultorioId, citaId],
    );
    if (result.rows.length === 0) {
      throw new ReservaStockCitaNoEncontradaError();
    }
    return result.rows;
  }

  private registrarMovimiento(
    cliente: ClienteTransaccional,
    consultorioId: string,
    citaId: string,
    insumoId: string,
    tipo: 'COMPROMISO' | 'CONSUMO' | 'LIBERACION',
    cantidad: number,
  ) {
    return cliente.query(
      `INSERT INTO movimientos_insumo (
         consultorio_id, insumo_id, cita_id, tipo, cantidad
       ) VALUES ($1, $2, $3, $4, $5::numeric)`,
      [consultorioId, insumoId, citaId, tipo, cantidad],
    );
  }
}
