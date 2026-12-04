import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { PoolClient } from 'pg';
import { DatabaseService } from '../../../shared/database/database.service';
import {
  alertaReposicion,
  DatosActualizarInsumo,
  DatosCrearInsumo,
  Insumo,
  InsumoInsuficiente,
  RecetaItem,
  RecetaVinculada,
  ResumenReceta,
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
  sku?: string;
  nombre: string;
  categoria?: string;
  unidadMedida: string;
  stockFisico: number | string;
  stockComprometido: number | string;
  stockMinimo: number | string;
  esCritico?: boolean;
  recetasVinculadas?: RecetaVinculada[];
}

interface ResumenRecetaDbRow extends Record<string, unknown> {
  servicioId: string;
  servicioCodigo: string;
  servicioNombre: string;
  servicioActivo: boolean;
  citasReservadas: number | string;
  items: RecetaItem[];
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
    ...(row.sku !== undefined ? { sku: row.sku } : {}),
    nombre: row.nombre,
    ...(row.categoria !== undefined ? { categoria: row.categoria } : {}),
    unidadMedida: row.unidadMedida,
    stockFisico,
    stockComprometido,
    stockDisponibleReal: disponible,
    stockMinimo,
    alertaReposicion: alertaReposicion(disponible, stockMinimo),
    ...(row.esCritico !== undefined ? { esCritico: row.esCritico } : {}),
    ...(row.recetasVinculadas !== undefined
      ? {
          recetasVinculadas: Array.isArray(row.recetasVinculadas)
            ? row.recetasVinculadas
            : [],
        }
      : {}),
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
           sku,
           nombre,
           categoria,
           unidad_medida AS "unidadMedida",
           stock_fisico::FLOAT8 AS "stockFisico",
           stock_comprometido::FLOAT8 AS "stockComprometido",
           stock_minimo::FLOAT8 AS "stockMinimo",
           es_critico AS "esCritico",
           COALESCE(
             (SELECT json_agg(
                json_build_object('servicioId', s.id, 'servicioNombre', s.nombre)
                ORDER BY s.nombre ASC
              )
              FROM receta_items r
              JOIN servicios s
                ON s.consultorio_id = r.consultorio_id
               AND s.id = r.servicio_id
              WHERE r.consultorio_id = insumos.consultorio_id
                AND r.insumo_id = insumos.id
                AND s.activo = TRUE),
             '[]'::json
           ) AS "recetasVinculadas"
         FROM insumos
         WHERE activo = TRUE
         ORDER BY es_critico DESC, nombre ASC`,
      );
      return result.rows.map(presentarInsumo);
    });
  }

  /**
   * Crea un nuevo producto/insumo en el catálogo del consultorio.
   */
  async crearInsumo(consultorioId: string, datos: DatosCrearInsumo): Promise<Insumo> {
    return this.db.withTenantTx(consultorioId, async (client) => {
      const duplicado = await client.query<{ id: string }>(
        'SELECT id FROM insumos WHERE LOWER(sku) = LOWER($1) LIMIT 1',
        [datos.sku],
      );
      if (duplicado.rows[0]) {
        throw new ConflictException({
          code: 'DUPLICATE_INSUMO_SKU',
          message: `Ya existe un insumo registrado con el SKU ${datos.sku}.`,
        });
      }

      const result = await client.query<InsumoDbRow>(
        `INSERT INTO insumos (
           consultorio_id,
           sku,
           nombre,
           categoria,
           unidad_medida,
           stock_fisico,
           stock_comprometido,
           stock_minimo,
           es_critico,
           activo
         ) VALUES ($1, $2, $3, $4, $5, $6, 0, $7, $8, TRUE)
         RETURNING
           id,
           sku,
           nombre,
           categoria,
           unidad_medida AS "unidadMedida",
           stock_fisico::FLOAT8 AS "stockFisico",
           stock_comprometido::FLOAT8 AS "stockComprometido",
           stock_minimo::FLOAT8 AS "stockMinimo",
           es_critico AS "esCritico"`,
        [
          consultorioId,
          datos.sku,
          datos.nombre,
          datos.categoria,
          datos.unidadMedida,
          datos.stockFisico,
          datos.stockMinimo,
          datos.esCritico,
        ],
      );

      return presentarInsumo(result.rows[0]);
    });
  }

  /**
   * Actualiza los datos editables de un insumo activo (nombre, categoría, unidad, mínimo, criticidad).
   */
  async actualizarInsumo(
    consultorioId: string,
    insumoId: string,
    datos: DatosActualizarInsumo,
  ): Promise<Insumo> {
    return this.db.withTenantTx(consultorioId, async (client) => {
      const updated = await client.query<InsumoDbRow>(
        `UPDATE insumos
         SET nombre = COALESCE($2, nombre),
             categoria = COALESCE($3, categoria),
             unidad_medida = COALESCE($4, unidad_medida),
             stock_minimo = COALESCE($5::numeric, stock_minimo),
             es_critico = COALESCE($6, es_critico),
             version = version + 1
         WHERE id = $1 AND activo = TRUE
         RETURNING
           id,
           sku,
           nombre,
           categoria,
           unidad_medida AS "unidadMedida",
           stock_fisico::FLOAT8 AS "stockFisico",
           stock_comprometido::FLOAT8 AS "stockComprometido",
           stock_minimo::FLOAT8 AS "stockMinimo",
           es_critico AS "esCritico"`,
        [
          insumoId,
          datos.nombre ?? null,
          datos.categoria ?? null,
          datos.unidadMedida ?? null,
          datos.stockMinimo ?? null,
          datos.esCritico ?? null,
        ],
      );

      if (!updated.rows[0]) {
        throw new NotFoundException({
          code: 'INSUMO_NOT_FOUND',
          message: 'El insumo no existe o está inactivo en este consultorio.',
        });
      }

      return presentarInsumo(updated.rows[0]);
    });
  }

  /**
   * Desactiva (baja lógica) un insumo si no tiene stock comprometido en citas activas.
   */
  async eliminarInsumo(consultorioId: string, insumoId: string): Promise<{ id: string }> {
    return this.db.withTenantTx(consultorioId, async (client) => {
      const actual = await client.query<{ id: string; stockComprometido: number }>(
        `SELECT id, stock_comprometido::FLOAT8 AS "stockComprometido"
         FROM insumos
         WHERE id = $1 AND activo = TRUE
         FOR UPDATE`,
        [insumoId],
      );
      if (!actual.rows[0]) {
        throw new NotFoundException({
          code: 'INSUMO_NOT_FOUND',
          message: 'El insumo no existe o ya fue eliminado.',
        });
      }
      if (Number(actual.rows[0].stockComprometido) > 0) {
        throw new ConflictException({
          code: 'INSUMO_HAS_COMMITTED_STOCK',
          message:
            'No se puede eliminar un insumo con stock comprometido en citas reservadas.',
        });
      }

      const recetas = await client.query<{ id: string; nombre: string }>(
        `SELECT s.id, s.nombre
         FROM receta_items r
         JOIN servicios s
           ON s.consultorio_id = r.consultorio_id
          AND s.id = r.servicio_id
         WHERE r.insumo_id = $1 AND s.activo = TRUE
         ORDER BY s.nombre ASC`,
        [insumoId],
      );
      if (recetas.rows.length > 0) {
        const nombres = recetas.rows.map((r) => r.nombre).join(', ');
        throw new ConflictException({
          code: 'INSUMO_EN_RECETAS',
          message: `No se puede eliminar este producto porque está vinculado a las recetas de: ${nombres}. Retíralo primero de esas recetas.`,
          recetas: recetas.rows,
        });
      }

      await client.query(
        'UPDATE insumos SET activo = FALSE, version = version + 1 WHERE id = $1',
        [insumoId],
      );

      return { id: insumoId };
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

  async listarRecetas(consultorioId: string): Promise<ResumenReceta[]> {
    return this.db.withTenantTx(consultorioId, async (client) => {
      const result = await client.query<ResumenRecetaDbRow>(
        `SELECT
           s.id AS "servicioId",
           s.codigo AS "servicioCodigo",
           s.nombre AS "servicioNombre",
           s.activo AS "servicioActivo",
           COALESCE(
             (SELECT COUNT(*)::INT
              FROM citas c
              WHERE c.consultorio_id = s.consultorio_id
                AND c.servicio_id = s.id
                AND c.estado = 'RESERVADA'),
             0
           ) AS "citasReservadas",
           COALESCE(
             (SELECT json_agg(
                json_build_object(
                  'insumoId', r.insumo_id,
                  'cantidadRequerida', r.cantidad_requerida::FLOAT8
                )
                ORDER BY r.insumo_id ASC
              )
              FROM receta_items r
              WHERE r.consultorio_id = s.consultorio_id
                AND r.servicio_id = s.id),
             '[]'::json
           ) AS items
         FROM servicios s
         WHERE s.tipo = 'PROCEDIMIENTO'
         ORDER BY s.activo DESC, s.nombre ASC`,
      );

      return result.rows.map((row) => ({
        servicioId: row.servicioId,
        servicioCodigo: row.servicioCodigo,
        servicioNombre: row.servicioNombre,
        servicioActivo: Boolean(row.servicioActivo),
        citasReservadas: numero(row.citasReservadas ?? 0),
        items: Array.isArray(row.items)
          ? row.items.map((item) => ({
              insumoId: item.insumoId,
              cantidadRequerida: numero(item.cantidadRequerida),
            }))
          : [],
      }));
    });
  }

  async configurarReceta(
    consultorioId: string,
    servicioId: string,
    items: RecetaItem[],
  ): Promise<RecetaItem[]> {
    if (items.length === 0) {
      throw new BadRequestException({
        code: 'RECIPE_EMPTY_NOT_ALLOWED',
        message:
          'La receta debe incluir al menos un insumo. Para eliminarla usa la acción de eliminar receta.',
      });
    }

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

  async eliminarReceta(
    consultorioId: string,
    servicioId: string,
  ): Promise<{ servicioId: string }> {
    return this.db.withTenantTx(consultorioId, async (client) => {
      const servicioRes = await client.query<{
        id: string;
        tipo: string;
        activo: boolean;
      }>(
        `SELECT id, tipo, activo
         FROM servicios
         WHERE id = $1
         FOR UPDATE`,
        [servicioId],
      );
      const servicio = servicioRes.rows[0];
      if (!servicio) {
        throw new NotFoundException({
          code: 'SERVICIO_NOT_FOUND',
          message: 'El servicio no existe en este consultorio.',
        });
      }
      if (servicio.tipo !== 'PROCEDIMIENTO') {
        throw new BadRequestException({
          code: 'RECETA_NO_APLICA',
          message:
            'Solo los servicios de tipo PROCEDIMIENTO pueden tener recetas de insumos.',
        });
      }
      if (servicio.activo === true) {
        throw new ConflictException({
          code: 'PROCEDIMIENTO_ACTIVO_CON_RECETA',
          message:
            'No se puede eliminar la receta mientras el procedimiento esté activo en el catálogo. Desactívalo primero en Administración.',
        });
      }

      const citasRes = await client.query<{ total: number | string }>(
        `SELECT COUNT(*)::INT AS total
         FROM citas
         WHERE servicio_id = $1 AND estado = 'RESERVADA'`,
        [servicioId],
      );
      if (numero(citasRes.rows[0]?.total ?? 0) > 0) {
        throw new ConflictException({
          code: 'PROCEDIMIENTO_ACTIVO_CON_RECETA',
          message:
            'No se puede eliminar la receta porque el procedimiento tiene citas reservadas activas.',
        });
      }

      await client.query('DELETE FROM receta_items WHERE servicio_id = $1', [
        servicioId,
      ]);
      return { servicioId };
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
        message: 'Solo los servicios de tipo PROCEDIMIENTO pueden tener recetas de insumos.',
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
