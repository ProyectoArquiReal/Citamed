import { cleanup, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import EditorReceta from './EditorReceta';
import { guardarReceta, listarProcedimientos, obtenerReceta } from '../../services/inventarioService';
import { SERVICIOS_MOCK } from '../../mocks/agendaMock';
import type { Insumo } from '../../types/inventario';

vi.mock('../../services/inventarioService', () => ({
  MENSAJES_INVENTARIO: {},
  guardarReceta: vi.fn(),
  listarProcedimientos: vi.fn(),
  obtenerReceta: vi.fn(),
}));
vi.mock('../../services/citasService', () => ({ mensajeDeError: () => 'No se pudo completar la operación.' }));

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
const INSUMOS = [insumo('sellador', 'Sellador endodóntico'), insumo('limas', 'Limas endodónticas')];
const PROCEDIMIENTO = SERVICIOS_MOCK.filter((s) => s.tipo === 'PROCEDIMIENTO')[0];

async function abrirEditor() {
  render(<EditorReceta insumos={INSUMOS} puedeEditar />);
  return screen.findByLabelText('Cantidad requerida');
}

describe('EditorReceta', () => {
  beforeEach(() => {
    vi.mocked(listarProcedimientos).mockResolvedValue([PROCEDIMIENTO]);
    vi.mocked(obtenerReceta).mockResolvedValue([{ insumoId: 'sellador', cantidadRequerida: 0.3 }]);
    vi.mocked(guardarReceta).mockImplementation(async (_id, items) => items);
  });
  afterEach(cleanup);

  it('guarda cantidades decimales', async () => {
    const user = userEvent.setup();
    const cantidad = await abrirEditor();
    expect(cantidad).toHaveValue(0.3);

    await user.clear(cantidad);
    await user.type(cantidad, '0.5');
    await user.click(screen.getByRole('button', { name: 'Guardar receta' }));

    expect(guardarReceta).toHaveBeenCalledWith(PROCEDIMIENTO.id, [
      { insumoId: 'sellador', cantidadRequerida: 0.5 },
    ]);
    expect(await screen.findByText(/guardada \(1 insumos\)/)).toBeInTheDocument();
  });

  it.each(['0', '0.0001'])('no deja guardar %s', async (valor) => {
    const user = userEvent.setup();
    const cantidad = await abrirEditor();
    await user.clear(cantidad);
    await user.type(cantidad, valor);

    expect(screen.getByRole('button', { name: 'Guardar receta' })).toBeDisabled();
    expect(screen.getByText(/hasta 3 decimales/)).toBeInTheDocument();
  });

  it('agrega y quita insumos sin repetirlos', async () => {
    const user = userEvent.setup();
    await abrirEditor();
    const agregar = screen.getByRole('button', { name: 'Agregar insumo' });
    await user.click(agregar);
    expect(screen.getAllByLabelText('Cantidad requerida')).toHaveLength(2);
    expect(agregar).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Quitar Limas endodónticas' }));
    expect(screen.getAllByLabelText('Cantidad requerida')).toHaveLength(1);
  });

  it('avisa si el servidor rechaza la receta', async () => {
    vi.mocked(guardarReceta).mockRejectedValue(new Error('400'));
    const user = userEvent.setup();
    await abrirEditor();
    await user.click(screen.getByRole('button', { name: 'Guardar receta' }));
    expect(await screen.findByText('No se pudo completar la operación.')).toBeInTheDocument();
  });

  it('en modo consulta muestra la cantidad sin editar', async () => {
    render(<EditorReceta insumos={INSUMOS} puedeEditar={false} />);
    expect(await screen.findByText('× 0.3')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Guardar receta' })).not.toBeInTheDocument();
  });

  it('informa cuando no hay procedimientos o falla la carga', async () => {
    vi.mocked(listarProcedimientos).mockResolvedValueOnce([]);
    render(<EditorReceta insumos={INSUMOS} puedeEditar />);
    expect(await screen.findByText('No hay procedimientos configurados')).toBeInTheDocument();
    cleanup();

    vi.mocked(listarProcedimientos).mockRejectedValueOnce(new Error('500'));
    render(<EditorReceta insumos={INSUMOS} puedeEditar />);
    expect(await screen.findByText('No se pudo completar la operación.')).toBeInTheDocument();
  });
});
