import { cleanup, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import EditorReceta from './EditorReceta';
import { eliminarReceta, guardarReceta } from '../../services/inventarioService';
import type { Insumo, ResumenReceta } from '../../types/inventario';

vi.mock('../../services/inventarioService', () => ({
  MENSAJES_INVENTARIO: {},
  guardarReceta: vi.fn(),
  eliminarReceta: vi.fn(),
}));
vi.mock('../../services/citasService', () => ({
  mensajeDeError: (error: unknown) =>
    error instanceof Error && error.message !== '400'
      ? error.message
      : 'No se pudo completar la operación.',
}));

const insumo = (id: string, nombre: string): Insumo => ({
  id,
  nombre,
  unidadMedida: 'G',
  stockFisico: 180,
  stockComprometido: 0,
  stockDisponibleReal: 180,
  stockMinimo: 30,
  alertaReposicion: false,
});
const INSUMOS = [
  insumo('sellador', 'Sellador endodóntico'),
  insumo('limas', 'Limas endodónticas'),
];

const PROCEDIMIENTO_BASE: ResumenReceta = {
  servicioId: 'srv-002',
  servicioCodigo: 'SRV-002',
  servicioNombre: 'Profilaxis y Limpieza Dental',
  servicioActivo: true,
  citasReservadas: 0,
  items: [{ insumoId: 'sellador', cantidadRequerida: 0.3 }],
};

describe('EditorReceta', () => {
  beforeEach(() => {
    vi.mocked(guardarReceta).mockImplementation(async (_id, items) => items);
    vi.mocked(eliminarReceta).mockResolvedValue(undefined);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('guarda cantidades decimales', async () => {
    const user = userEvent.setup();
    const onRecetaGuardada = vi.fn();
    render(
      <EditorReceta
        insumos={INSUMOS}
        puedeEditar
        procedimiento={PROCEDIMIENTO_BASE}
        onRecetaGuardada={onRecetaGuardada}
      />,
    );

    const cantidad = screen.getByLabelText('Cantidad requerida');
    expect(cantidad).toHaveValue(0.3);

    await user.clear(cantidad);
    await user.type(cantidad, '0.5');
    await user.click(screen.getByRole('button', { name: 'Guardar receta' }));

    expect(guardarReceta).toHaveBeenCalledWith('srv-002', [
      { insumoId: 'sellador', cantidadRequerida: 0.5 },
    ]);
    expect(onRecetaGuardada).toHaveBeenCalledWith('srv-002', [
      { insumoId: 'sellador', cantidadRequerida: 0.5 },
    ]);
    expect(await screen.findByText(/guardada \(1 insumo\)/)).toBeInTheDocument();
  });

  it.each(['0', '0.0001'])('no deja guardar %s', async (valor) => {
    const user = userEvent.setup();
    render(<EditorReceta insumos={INSUMOS} puedeEditar procedimiento={PROCEDIMIENTO_BASE} />);
    const cantidad = screen.getByLabelText('Cantidad requerida');
    await user.clear(cantidad);
    await user.type(cantidad, valor);

    expect(screen.getByRole('button', { name: 'Guardar receta' })).toBeDisabled();
    expect(screen.getByText(/hasta 3 decimales/)).toBeInTheDocument();
  });

  it('exige al menos 1 insumo para guardar la receta', async () => {
    const user = userEvent.setup();
    render(<EditorReceta insumos={INSUMOS} puedeEditar procedimiento={PROCEDIMIENTO_BASE} />);

    await user.click(screen.getByRole('button', { name: 'Quitar Sellador endodóntico' }));
    expect(screen.getByRole('button', { name: 'Guardar receta' })).toBeDisabled();
    expect(screen.getByText(/Una receta no puede quedar vacía/)).toBeInTheDocument();
  });

  it('agrega y quita insumos sin repetirlos', async () => {
    const user = userEvent.setup();
    render(<EditorReceta insumos={INSUMOS} puedeEditar procedimiento={PROCEDIMIENTO_BASE} />);
    const agregar = screen.getByRole('button', { name: 'Agregar insumo' });
    await user.click(agregar);
    expect(screen.getAllByLabelText('Cantidad requerida')).toHaveLength(2);
    expect(agregar).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Quitar Limas endodónticas' }));
    expect(screen.getAllByLabelText('Cantidad requerida')).toHaveLength(1);
  });

  it('muestra aviso informativo cuando existen citas reservadas activas', () => {
    render(
      <EditorReceta
        insumos={INSUMOS}
        puedeEditar
        procedimiento={{ ...PROCEDIMIENTO_BASE, citasReservadas: 3 }}
      />,
    );

    expect(screen.getByRole('note')).toHaveTextContent('3 citas reservadas activas');
  });

  it('permite eliminar receta y muestra el error 409 del backend si no procede', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const onRecetaEliminada = vi.fn();
    const user = userEvent.setup();
    render(
      <EditorReceta
        insumos={INSUMOS}
        puedeEditar
        procedimiento={{ ...PROCEDIMIENTO_BASE, servicioActivo: false }}
        onRecetaEliminada={onRecetaEliminada}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Eliminar receta' }));
    expect(eliminarReceta).toHaveBeenCalledWith('srv-002');
    expect(onRecetaEliminada).toHaveBeenCalledWith('srv-002');
    expect(await screen.findByText(/eliminada/)).toBeInTheDocument();

    vi.mocked(eliminarReceta).mockRejectedValueOnce(
      new Error('No se puede eliminar la receta de un procedimiento activo.'),
    );
    await user.click(screen.getByRole('button', { name: 'Eliminar receta' }));
    expect(
      await screen.findByText('No se puede eliminar la receta de un procedimiento activo.'),
    ).toBeInTheDocument();
  });

  it('avisa si el servidor rechaza la receta al guardar', async () => {
    vi.mocked(guardarReceta).mockRejectedValue(new Error('400'));
    const user = userEvent.setup();
    render(<EditorReceta insumos={INSUMOS} puedeEditar procedimiento={PROCEDIMIENTO_BASE} />);
    await user.click(screen.getByRole('button', { name: 'Guardar receta' }));
    expect(await screen.findByText('No se pudo completar la operación.')).toBeInTheDocument();
  });

  it('en modo consulta muestra la cantidad sin editar', () => {
    render(
      <EditorReceta
        insumos={INSUMOS}
        puedeEditar={false}
        procedimiento={PROCEDIMIENTO_BASE}
      />,
    );
    expect(screen.getByText('× 0.3')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Guardar receta' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Eliminar receta' })).not.toBeInTheDocument();
  });
});
