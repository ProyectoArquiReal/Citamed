import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Inventario from './Inventario';
import type { Insumo } from '../types/inventario';

const mocks = vi.hoisted(() => ({
  actualizable: true,
  role: 'ADMIN_BODEGA',
  listarInsumos: vi.fn(),
  reponerInsumo: vi.fn(),
  crearInsumo: vi.fn(),
  actualizarInsumo: vi.fn(),
  eliminarInsumo: vi.fn(),
}));

vi.mock('../services/authService', () => ({
  getSession: () => ({ token: 'token', role: mocks.role, email: 'bodega@citamed.test' }),
  tienePermisoSesion: (_session: unknown, permiso: string) =>
    permiso === 'inventario:gestionar' && mocks.actualizable,
}));
vi.mock('../services/citasService', () => ({
  USANDO_MOCKS: false,
  mensajeDeError: (error: unknown) => (error instanceof Error ? error.message : 'Error del servidor'),
}));
vi.mock('../services/inventarioService', () => ({
  MENSAJES_INVENTARIO: { 404: 'Inventario no disponible', 409: 'Registro modificado' },
  listarInsumos: mocks.listarInsumos,
  reponerInsumo: mocks.reponerInsumo,
  crearInsumo: mocks.crearInsumo,
  actualizarInsumo: mocks.actualizarInsumo,
  eliminarInsumo: mocks.eliminarInsumo,
}));

const insumo: Insumo = {
  id: 'ins-01',
  sku: 'ANEST-01',
  nombre: 'Anestesia local',
  categoria: 'ANESTESIA',
  unidadMedida: 'CARTUCHO',
  stockFisico: 12,
  stockComprometido: 9,
  stockDisponibleReal: 3,
  stockMinimo: 5,
  alertaReposicion: true,
  esCritico: true,
  recetasVinculadas: [{ servicioId: 'srv-01', servicioNombre: 'Endodoncia' }],
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.actualizable = true;
  mocks.role = 'ADMIN_BODEGA';
  mocks.listarInsumos.mockResolvedValue([insumo]);
  mocks.reponerInsumo.mockImplementation(async () => ({
    ...insumo,
    stockFisico: 15,
    stockDisponibleReal: 6,
    alertaReposicion: false,
  }));
  mocks.crearInsumo.mockResolvedValue({
    id: 'ins-02',
    sku: 'GUANTE-M',
    nombre: 'Guantes',
    categoria: 'GENERAL',
    unidadMedida: 'CAJA',
    stockFisico: 10,
    stockComprometido: 0,
    stockDisponibleReal: 10,
    stockMinimo: 5,
    alertaReposicion: false,
    esCritico: true,
  });
  mocks.actualizarInsumo.mockImplementation(async (_id: string, payload: Partial<Insumo>) => ({
    ...insumo,
    ...payload,
    nombre: payload.nombre ?? 'Anestesia actualizada',
  }));
  mocks.eliminarInsumo.mockResolvedValue({ id: 'ins-01' });
});

describe('Inventario', () => {
  it('permite reponer, crear, editar y eliminar productos y conserva el saldo disponible', async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<Inventario />);

    expect(
      await screen.findByRole('heading', { name: 'Inventario y productos' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Recetas' })).not.toBeInTheDocument();
    expect(screen.getAllByText('3')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Nuevo producto' })).toBeInTheDocument();

    await user.click(screen.getAllByRole('button', { name: 'Reponer' })[0]);
    expect(screen.getByRole('dialog', { name: 'Registrar reposición' })).toBeInTheDocument();
    await user.type(screen.getByLabelText('Cantidad recibida'), '3');
    await user.click(screen.getByRole('button', { name: 'Guardar reposición' }));
    await waitFor(() =>
      expect(mocks.reponerInsumo).toHaveBeenCalledWith('ins-01', {
        cantidad: 3,
        motivo: 'Compra a proveedor',
      }),
    );
    expect(
      await screen.findByText('+3 cartuchos de Anestesia local. Disponible real: 6.'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Nuevo producto' }));
    await user.type(screen.getByLabelText('SKU / Código *'), 'guante-m');
    await user.type(screen.getByLabelText('Nombre del producto *'), 'Guantes');
    await user.click(screen.getByRole('button', { name: 'Crear producto' }));
    await waitFor(() =>
      expect(mocks.crearInsumo).toHaveBeenCalledWith(
        expect.objectContaining({
          sku: 'GUANTE-M',
          nombre: 'Guantes',
        }),
      ),
    );
    expect(
      await screen.findByText('Producto "Guantes" añadido al inventario.'),
    ).toBeInTheDocument();

    await user.click(screen.getAllByRole('button', { name: 'Editar Anestesia local' })[0]);
    expect(screen.getByRole('dialog', { name: 'Editar producto' })).toBeInTheDocument();
    const dialog = within(screen.getByRole('dialog', { name: 'Editar producto' }));
    expect(dialog.getByRole('note')).toHaveTextContent('Endodoncia');
    await user.clear(dialog.getByLabelText('Nombre del producto *'));
    await user.type(dialog.getByLabelText('Nombre del producto *'), 'Anestesia actualizada');
    await user.click(dialog.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() =>
      expect(mocks.actualizarInsumo).toHaveBeenCalledWith(
        'ins-01',
        expect.objectContaining({
          nombre: 'Anestesia actualizada',
        }),
      ),
    );

    await user.click(screen.getAllByRole('button', { name: 'Eliminar Anestesia actualizada' })[0]);
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('Anestesia actualizada'));
    await waitFor(() => expect(mocks.eliminarInsumo).toHaveBeenCalledWith('ins-01'));
    expect(
      screen.queryByRole('button', { name: 'Editar Anestesia actualizada' }),
    ).not.toBeInTheDocument();
  }, 15_000);

  it('restringe acciones en modo consulta', async () => {
    mocks.actualizable = false;
    mocks.role = 'RECEPCIONISTA';
    render(<Inventario />);

    expect(await screen.findByText(/Modo consulta/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Nuevo producto' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reponer' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Editar Anestesia local/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Eliminar Anestesia local/ })).not.toBeInTheDocument();
  });

  it('muestra el error del backend si eliminar insumo falla por regla de negocio (409)', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    mocks.eliminarInsumo.mockRejectedValueOnce(
      new Error('No se puede eliminar este producto porque forma parte de la receta de: Endodoncia.'),
    );
    render(<Inventario />);

    await userEvent.click(
      (await screen.findAllByRole('button', { name: 'Eliminar Anestesia local' }))[0],
    );
    expect(
      await screen.findByText(
        'No se puede eliminar este producto porque forma parte de la receta de: Endodoncia.',
      ),
    ).toBeInTheDocument();
  });

  it('muestra el error de carga y permite reintentar', async () => {
    mocks.listarInsumos
      .mockRejectedValueOnce(new Error('Servicio de inventario no disponible'))
      .mockResolvedValueOnce([insumo]);
    render(<Inventario />);

    expect(await screen.findByText('Servicio de inventario no disponible')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findAllByText('Anestesia local')).toHaveLength(2);
    expect(mocks.listarInsumos).toHaveBeenCalledTimes(2);
  });
});
