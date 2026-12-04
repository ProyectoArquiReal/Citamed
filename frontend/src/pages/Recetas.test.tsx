import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Recetas from './Recetas';
import type { Insumo, ResumenReceta } from '../types/inventario';

const mocks = vi.hoisted(() => ({
  puedeEditar: true,
  role: 'ADMIN_BODEGA',
  listarRecetas: vi.fn(),
  listarInsumos: vi.fn(),
  guardarReceta: vi.fn(),
  eliminarReceta: vi.fn(),
}));

vi.mock('../services/authService', () => ({
  getSession: () => ({ token: 'token', role: mocks.role, email: 'bodega@citamed.test' }),
  tienePermisoSesion: (_session: unknown, permiso: string) =>
    permiso === 'inventario:gestionar' && mocks.puedeEditar,
}));

vi.mock('../services/citasService', () => ({
  USANDO_MOCKS: false,
  mensajeDeError: (error: unknown) =>
    error instanceof Error ? error.message : 'Error del servidor',
}));

vi.mock('../services/inventarioService', () => ({
  MENSAJES_INVENTARIO: { 404: 'No disponible', 409: 'Conflicto' },
  listarRecetas: mocks.listarRecetas,
  listarInsumos: mocks.listarInsumos,
  guardarReceta: mocks.guardarReceta,
  eliminarReceta: mocks.eliminarReceta,
}));

const insumos: Insumo[] = [
  {
    id: 'ins-01',
    sku: 'ANEST-01',
    nombre: 'Anestesia local',
    unidadMedida: 'CARTUCHO',
    stockFisico: 10,
    stockComprometido: 2,
    stockDisponibleReal: 8,
    stockMinimo: 3,
    alertaReposicion: false,
  },
];

const recetas: ResumenReceta[] = [
  {
    servicioId: 'srv-002',
    servicioCodigo: 'SRV-002',
    servicioNombre: 'Profilaxis y Limpieza Dental',
    servicioActivo: true,
    citasReservadas: 2,
    items: [{ insumoId: 'ins-01', cantidadRequerida: 1 }],
  },
  {
    servicioId: 'srv-003',
    servicioCodigo: 'SRV-003',
    servicioNombre: 'Endodoncia Molar',
    servicioActivo: false,
    citasReservadas: 0,
    items: [],
  },
];

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.puedeEditar = true;
  mocks.role = 'ADMIN_BODEGA';
  mocks.listarRecetas.mockResolvedValue(recetas);
  mocks.listarInsumos.mockResolvedValue(insumos);
  mocks.guardarReceta.mockImplementation(async (_id, items) => items);
  mocks.eliminarReceta.mockResolvedValue(undefined);
});

describe('Recetas', () => {
  it('lista procedimientos activos e inactivos con su estado y citas reservadas y permite editar/crear recetas', async () => {
    const user = userEvent.setup();
    render(<Recetas />);

    expect(await screen.findByRole('heading', { name: 'Recetas clínicas' })).toBeInTheDocument();
    expect(screen.getByText('Profilaxis y Limpieza Dental', { selector: 'p' })).toBeInTheDocument();
    expect(screen.getByText('Endodoncia Molar', { selector: 'p' })).toBeInTheDocument();
    expect(screen.getAllByText('Configurada (1 insumo)')).toHaveLength(2);
    expect(screen.getByText('Sin receta')).toBeInTheDocument();
    expect(screen.getByText('2 citas reservadas')).toBeInTheDocument();
    expect(screen.getByText('0 citas reservadas')).toBeInTheDocument();
    expect(screen.getByText('Inactivo')).toBeInTheDocument();

    // Seleccionar el procedimiento sin receta y agregar un insumo para guardarlo.
    await user.click(screen.getByRole('button', { name: /Endodoncia Molar/ }));
    expect(screen.getByRole('heading', { name: 'Endodoncia Molar' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Agregar insumo' }));
    await user.click(screen.getByRole('button', { name: 'Guardar receta' }));

    expect(mocks.guardarReceta).toHaveBeenCalledWith('srv-003', [
      { insumoId: 'ins-01', cantidadRequerida: 1 },
    ]);
    expect(await screen.findByText('Receta de Endodoncia Molar guardada (1 insumo).')).toBeInTheDocument();
    expect(screen.getAllByText('Configurada (1 insumo)')).toHaveLength(3);
  });

  it('muestra modo consulta sin botones de edición para perfiles de solo lectura', async () => {
    mocks.puedeEditar = false;
    mocks.role = 'RECEPCIONISTA';
    render(<Recetas />);

    expect(await screen.findByText(/Modo consulta/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Guardar receta' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Eliminar receta' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Agregar insumo' })).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Insumo' })).not.toBeInTheDocument();
    expect(screen.queryByRole('spinbutton', { name: 'Cantidad requerida' })).not.toBeInTheDocument();
  });

  it('muestra error de carga y permite reintentar', async () => {
    mocks.listarRecetas
      .mockRejectedValueOnce(new Error('Fallo al cargar recetas'))
      .mockResolvedValueOnce(recetas);
    render(<Recetas />);

    expect(await screen.findByText('Fallo al cargar recetas')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(
      await screen.findByRole('heading', { name: 'Profilaxis y Limpieza Dental' }),
    ).toBeInTheDocument();
  });
});
