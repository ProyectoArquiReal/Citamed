import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { DatabaseService } from '../../../shared/database/database.service';
import { ClienteTransaccional } from '../application/cliente-transaccional';
import {
  RecetaProcedimientoVaciaError,
  ReservaStockCitaNoEncontradaError,
  StockCitaInconsistenteError,
  StockInsuficienteError,
} from '../domain/errores-inventario';
import { PostgresInventarioRepository } from './postgres-inventario.repository';

type RespuestaConsulta = { rows: Record<string, unknown>[]; rowCount: number | null };

function crearRepositorio(respuestas: RespuestaConsulta[]) {
  const query = vi.fn(async () => respuestas.shift() ?? { rows: [], rowCount: 0 });
  const cliente = { query };
  const db = {
    withTenantTx: vi.fn(
      async (_consultorioId: string, ejecutar: (client: typeof cliente) => unknown) =>
        ejecutar(cliente),
    ),
  };
  return {
    repository: new PostgresInventarioRepository(db as unknown as DatabaseService),
    cliente: cliente as unknown as ClienteTransaccional,
    query,
    db,
  };
}

const insumoDb = {
  id: 'insumo-1',
  nombre: 'Anestesia',
  unidadMedida: 'CARTUCHO',
  stockFisico: '12.000',
  stockComprometido: '2.000',
  stockMinimo: '11.000',
};

const recetaDb = {
  insumoId: 'insumo-1',
  nombre: 'Anestesia',
  cantidadRequerida: 2,
  stockFisico: 10,
  stockComprometido: 3,
  activo: true,
};

const reservaDb = {
  id: 'reserva-1',
  insumoId: 'insumo-1',
  cantidad: 2,
  stockFisico: 10,
  stockComprometido: 4,
};

function respuesta(...rows: Record<string, unknown>[]): RespuestaConsulta {
  return { rows, rowCount: rows.length };
}

describe('PostgresInventarioRepository', () => {
  it('presenta el disponible, la alerta y las recetas vinculadas para los insumos activos', async () => {
    const { repository } = crearRepositorio([
      respuesta({
        ...insumoDb,
        recetasVinculadas: [{ servicioId: 'servicio-1', servicioNombre: 'Profilaxis' }],
      }),
    ]);
    await expect(repository.listarInsumos('consultorio-1')).resolves.toEqual([
      {
        id: 'insumo-1',
        nombre: 'Anestesia',
        unidadMedida: 'CARTUCHO',
        stockFisico: 12,
        stockComprometido: 2,
        stockDisponibleReal: 10,
        stockMinimo: 11,
        alertaReposicion: true,
        recetasVinculadas: [{ servicioId: 'servicio-1', servicioNombre: 'Profilaxis' }],
      },
    ]);
  });

  it('crea un insumo en el consultorio y rechaza un SKU duplicado', async () => {
    const nuevoInsumo = {
      sku: 'OD-GUANTES',
      nombre: 'Guantes de nitrilo',
      categoria: 'BIOSEGURIDAD',
      unidadMedida: 'CAJA',
      stockFisico: 20,
      stockMinimo: 5,
      esCritico: true,
    };
    const { repository, query, db } = crearRepositorio([
      respuesta(),
      respuesta({
        id: 'insumo-2',
        ...nuevoInsumo,
        stockComprometido: 0,
      }),
    ]);

    await expect(repository.crearInsumo('consultorio-1', nuevoInsumo)).resolves.toEqual({
      id: 'insumo-2',
      ...nuevoInsumo,
      stockComprometido: 0,
      stockDisponibleReal: 20,
      alertaReposicion: false,
    });
    expect(db.withTenantTx).toHaveBeenCalledWith('consultorio-1', expect.any(Function));
    expect(query.mock.calls[1][0]).toContain('INSERT INTO insumos');
    expect(query.mock.calls[1][1]).toEqual([
      'consultorio-1',
      'OD-GUANTES',
      'Guantes de nitrilo',
      'BIOSEGURIDAD',
      'CAJA',
      20,
      5,
      true,
    ]);

    const duplicado = crearRepositorio([respuesta({ id: 'insumo-existente' })]);
    await expect(
      duplicado.repository.crearInsumo('consultorio-1', nuevoInsumo),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(duplicado.query).toHaveBeenCalledOnce();
  });

  it('actualiza los metadatos del insumo y reporta cuando no está activo', async () => {
    const datos = {
      nombre: 'Anestesia local',
      categoria: 'ANESTESIA',
      unidadMedida: 'UNIDAD',
      stockMinimo: 4,
      esCritico: false,
    };
    const { repository, query } = crearRepositorio([
      respuesta({
        ...insumoDb,
        sku: 'AN-01',
        categoria: 'ANESTESIA',
        nombre: 'Anestesia local',
        unidadMedida: 'UNIDAD',
        stockMinimo: 4,
        esCritico: false,
      }),
    ]);

    await expect(
      repository.actualizarInsumo('consultorio-1', 'insumo-1', datos),
    ).resolves.toMatchObject({
      id: 'insumo-1',
      sku: 'AN-01',
      nombre: 'Anestesia local',
      categoria: 'ANESTESIA',
      unidadMedida: 'UNIDAD',
      stockMinimo: 4,
      esCritico: false,
    });
    expect(query.mock.calls[0][0]).toContain('version = version + 1');
    expect(query.mock.calls[0][1]).toEqual([
      'insumo-1',
      'Anestesia local',
      'ANESTESIA',
      'UNIDAD',
      4,
      false,
    ]);

    const noEncontrado = crearRepositorio([respuesta()]);
    await expect(
      noEncontrado.repository.actualizarInsumo('consultorio-1', 'insumo-1', {}),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('elimina lógicamente el insumo solo cuando no tiene stock comprometido ni recetas activas (Regla A1)', async () => {
    const { repository, query } = crearRepositorio([
      respuesta({ id: 'insumo-1', stockComprometido: 0 }),
      respuesta(),
      respuesta(),
    ]);
    await expect(
      repository.eliminarInsumo('consultorio-1', 'insumo-1'),
    ).resolves.toEqual({ id: 'insumo-1' });
    expect(query.mock.calls[0][0]).toContain('FOR UPDATE');
    expect(query.mock.calls[1][0]).toContain('FROM receta_items');
    expect(query.mock.calls[2][0]).toContain('activo = FALSE');

    const enRecetas = crearRepositorio([
      respuesta({ id: 'insumo-1', stockComprometido: 0 }),
      respuesta(
        { id: 'servicio-1', nombre: 'Endodoncia' },
        { id: 'servicio-2', nombre: 'Profilaxis' },
      ),
    ]);
    await expect(
      enRecetas.repository.eliminarInsumo('consultorio-1', 'insumo-1'),
    ).rejects.toMatchObject({
      response: {
        code: 'INSUMO_EN_RECETAS',
        recetas: [
          { id: 'servicio-1', nombre: 'Endodoncia' },
          { id: 'servicio-2', nombre: 'Profilaxis' },
        ],
      },
    });
    expect(enRecetas.query).toHaveBeenCalledTimes(2);

    const comprometido = crearRepositorio([
      respuesta({ id: 'insumo-1', stockComprometido: 1 }),
    ]);
    await expect(
      comprometido.repository.eliminarInsumo('consultorio-1', 'insumo-1'),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(comprometido.query).toHaveBeenCalledOnce();

    const eliminado = crearRepositorio([respuesta()]);
    await expect(
      eliminado.repository.eliminarInsumo('consultorio-1', 'insumo-1'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('reponer solo aumenta el stock físico y registra el motivo en la misma transacción', async () => {
    const { repository, query, db } = crearRepositorio([
      respuesta({ id: 'insumo-1' }),
      respuesta({ ...insumoDb, stockFisico: 15 }),
      respuesta(),
    ]);
    const resultado = await repository.reponerInsumo(
      'consultorio-1',
      'insumo-1',
      3,
      '  Compra mensual  ',
    );

    expect(resultado.stockFisico).toBe(15);
    expect(resultado.stockComprometido).toBe(2);
    expect(db.withTenantTx).toHaveBeenCalledOnce();
    expect(query.mock.calls[1][0]).toContain('stock_fisico = stock_fisico +');
    expect(query.mock.calls[2][1]).toEqual(['consultorio-1', 'insumo-1', 3, 'Compra mensual']);
  });

  it('rechaza reponer un insumo inexistente o inactivo', async () => {
    const { repository } = crearRepositorio([respuesta()]);
    await expect(
      repository.reponerInsumo('consultorio-1', 'inexistente', 1, 'Compra'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('lee la receta únicamente para un procedimiento y traduce cantidades numéricas', async () => {
    const { repository } = crearRepositorio([
      respuesta({ id: 'servicio-1', tipo: 'PROCEDIMIENTO', activo: true }),
      respuesta({ insumoId: 'insumo-1', cantidadRequerida: '1.250' }),
    ]);
    await expect(repository.obtenerReceta('consultorio-1', 'servicio-1')).resolves.toEqual([
      { insumoId: 'insumo-1', cantidadRequerida: 1.25 },
    ]);
  });

  it('rechaza recetas para servicios inexistentes, inactivos o que son valoraciones', async () => {
    const inexistente = crearRepositorio([respuesta()]);
    await expect(
      inexistente.repository.obtenerReceta('consultorio-1', 'servicio-1'),
    ).rejects.toBeInstanceOf(NotFoundException);

    const inactivo = crearRepositorio([
      respuesta({ id: 'servicio-1', tipo: 'PROCEDIMIENTO', activo: false }),
    ]);
    await expect(
      inactivo.repository.obtenerReceta('consultorio-1', 'servicio-1'),
    ).rejects.toBeInstanceOf(NotFoundException);

    const valoracion = crearRepositorio([
      respuesta({ id: 'servicio-1', tipo: 'VALORACION', activo: true }),
    ]);
    await expect(
      valoracion.repository.obtenerReceta('consultorio-1', 'servicio-1'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('reemplaza de forma transaccional los items de receta y rechaza la lista vacía (Regla C)', async () => {
    const items = [{ insumoId: 'insumo-1', cantidadRequerida: 2 }];
    const { repository, query } = crearRepositorio([
      respuesta({ id: 'servicio-1', tipo: 'PROCEDIMIENTO', activo: true }),
      respuesta({ id: 'insumo-1' }),
      respuesta(),
      respuesta(),
    ]);
    await expect(
      repository.configurarReceta('consultorio-1', 'servicio-1', items),
    ).resolves.toEqual(items);
    expect(query.mock.calls[3][0]).toContain('UNNEST');

    const vacia = crearRepositorio([]);
    await expect(
      vacia.repository.configurarReceta('consultorio-1', 'servicio-1', []),
    ).rejects.toMatchObject({
      response: { code: 'RECIPE_EMPTY_NOT_ALLOWED' },
    });
    expect(vacia.query).not.toHaveBeenCalled();
  });

  it('lista el resumen de recetas de procedimientos con conteo de citas reservadas', async () => {
    const { repository, query } = crearRepositorio([
      respuesta({
        servicioId: 'servicio-1',
        servicioCodigo: 'PRO-001',
        servicioNombre: 'Profilaxis',
        servicioActivo: true,
        citasReservadas: 3,
        items: [{ insumoId: 'insumo-1', cantidadRequerida: '2.5' }],
      }),
    ]);

    await expect(repository.listarRecetas('consultorio-1')).resolves.toEqual([
      {
        servicioId: 'servicio-1',
        servicioCodigo: 'PRO-001',
        servicioNombre: 'Profilaxis',
        servicioActivo: true,
        citasReservadas: 3,
        items: [{ insumoId: 'insumo-1', cantidadRequerida: 2.5 }],
      },
    ]);
    expect(query.mock.calls[0][0]).toContain("tipo = 'PROCEDIMIENTO'");
  });

  it('elimina una receta solo si el procedimiento está inactivo y sin citas reservadas (Regla D1)', async () => {
    const exito = crearRepositorio([
      respuesta({ id: 'servicio-1', tipo: 'PROCEDIMIENTO', activo: false }),
      respuesta({ total: 0 }),
      respuesta(),
    ]);
    await expect(
      exito.repository.eliminarReceta('consultorio-1', 'servicio-1'),
    ).resolves.toEqual({ servicioId: 'servicio-1' });
    expect(exito.query.mock.calls[2][0]).toContain('DELETE FROM receta_items');

    const noExiste = crearRepositorio([respuesta()]);
    await expect(
      noExiste.repository.eliminarReceta('consultorio-1', 'servicio-1'),
    ).rejects.toBeInstanceOf(NotFoundException);

    const valoracion = crearRepositorio([
      respuesta({ id: 'servicio-1', tipo: 'VALORACION', activo: false }),
    ]);
    await expect(
      valoracion.repository.eliminarReceta('consultorio-1', 'servicio-1'),
    ).rejects.toBeInstanceOf(BadRequestException);

    const activo = crearRepositorio([
      respuesta({ id: 'servicio-1', tipo: 'PROCEDIMIENTO', activo: true }),
    ]);
    await expect(
      activo.repository.eliminarReceta('consultorio-1', 'servicio-1'),
    ).rejects.toMatchObject({
      response: { code: 'PROCEDIMIENTO_ACTIVO_CON_RECETA' },
    });

    const conCitas = crearRepositorio([
      respuesta({ id: 'servicio-1', tipo: 'PROCEDIMIENTO', activo: false }),
      respuesta({ total: 2 }),
    ]);
    await expect(
      conCitas.repository.eliminarReceta('consultorio-1', 'servicio-1'),
    ).rejects.toMatchObject({
      response: { code: 'PROCEDIMIENTO_ACTIVO_CON_RECETA' },
    });
  });

  it('rechaza recetas duplicadas o con insumos inactivos', async () => {
    const duplicada = crearRepositorio([
      respuesta({ id: 'servicio-1', tipo: 'PROCEDIMIENTO', activo: true }),
    ]);
    await expect(
      duplicada.repository.configurarReceta('consultorio-1', 'servicio-1', [
        { insumoId: 'insumo-1', cantidadRequerida: 1 },
        { insumoId: 'insumo-1', cantidadRequerida: 2 },
      ]),
    ).rejects.toBeInstanceOf(BadRequestException);

    const inactivo = crearRepositorio([
      respuesta({ id: 'servicio-1', tipo: 'PROCEDIMIENTO', activo: true }),
      { rows: [], rowCount: 0 },
    ]);
    await expect(
      inactivo.repository.configurarReceta('consultorio-1', 'servicio-1', [
        { insumoId: 'insumo-1', cantidadRequerida: 1 },
      ]),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('bloquea con FOR UPDATE y compromete stock al reservar una cita', async () => {
    const { repository, cliente, query } = crearRepositorio([
      respuesta({ existe: false }),
      respuesta(recetaDb),
      respuesta(),
      respuesta(),
      respuesta(),
    ]);
    await repository.reservarStockCita(
      cliente,
      'consultorio-1',
      'cita-1',
      'servicio-1',
    );

    expect(query.mock.calls[1][0]).toContain('FOR UPDATE OF i');
    expect(query.mock.calls[2][0]).toContain('stock_comprometido = stock_comprometido +');
    expect(query.mock.calls[3][0]).toContain('cita_insumo_reservas');
    expect(query.mock.calls[4][1]).toContain('COMPROMISO');
  });

  it('hace idempotente una reserva activa y bloquea receta vacía o stock insuficiente', async () => {
    const existente = crearRepositorio([respuesta({ existe: true })]);
    await existente.repository.reservarStockCita(
      existente.cliente,
      'consultorio-1',
      'cita-1',
      'servicio-1',
    );
    expect(existente.query).toHaveBeenCalledOnce();

    const vacia = crearRepositorio([respuesta({ existe: false }), respuesta()]);
    await expect(
      vacia.repository.reservarStockCita(
        vacia.cliente,
        'consultorio-1',
        'cita-1',
        'servicio-1',
      ),
    ).rejects.toBeInstanceOf(RecetaProcedimientoVaciaError);

    const insuficiente = crearRepositorio([
      respuesta({ existe: false }),
      respuesta({ ...recetaDb, stockFisico: 5, stockComprometido: 4 }),
    ]);
    await expect(
      insuficiente.repository.reservarStockCita(
        insuficiente.cliente,
        'consultorio-1',
        'cita-1',
        'servicio-1',
      ),
    ).rejects.toBeInstanceOf(StockInsuficienteError);
    expect(insuficiente.query).toHaveBeenCalledTimes(2);
  });

  it('consume físicamente las unidades comprometidas al completar una cita', async () => {
    const { repository, cliente, query } = crearRepositorio([
      respuesta(reservaDb),
      respuesta(),
      respuesta(),
      respuesta(),
    ]);
    await repository.completarStockCita(cliente, 'consultorio-1', 'cita-1');

    expect(query.mock.calls[0][0]).toContain('FOR UPDATE OF r, i');
    expect(query.mock.calls[1][0]).toContain('stock_fisico = stock_fisico -');
    expect(query.mock.calls[2][0]).toContain("estado = 'CONSUMIDO'");
    expect(query.mock.calls[3][1]).toContain('CONSUMO');
  });

  it('libera solo el stock comprometido al cancelar y evita saldos inconsistentes', async () => {
    const { repository, cliente, query } = crearRepositorio([
      respuesta(reservaDb),
      respuesta(),
      respuesta(),
      respuesta(),
    ]);
    await repository.liberarStockCita(cliente, 'consultorio-1', 'cita-1');
    expect(query.mock.calls[1][0]).toContain('stock_comprometido = stock_comprometido -');
    expect(query.mock.calls[2][0]).toContain("estado = 'LIBERADO'");
    expect(query.mock.calls[3][1]).toContain('LIBERACION');

    const inconsistente = crearRepositorio([
      respuesta({ ...reservaDb, stockComprometido: 1 }),
    ]);
    await expect(
      inconsistente.repository.liberarStockCita(
        inconsistente.cliente,
        'consultorio-1',
        'cita-1',
      ),
    ).rejects.toBeInstanceOf(StockCitaInconsistenteError);

    const sinReserva = crearRepositorio([respuesta()]);
    await expect(
      sinReserva.repository.completarStockCita(
        sinReserva.cliente,
        'consultorio-1',
        'cita-1',
      ),
    ).rejects.toBeInstanceOf(ReservaStockCitaNoEncontradaError);
  });
});
