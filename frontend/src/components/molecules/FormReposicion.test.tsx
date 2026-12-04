import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import FormReposicion from './FormReposicion';
import type { Insumo, ReponerInsumoRequest } from '../../types/inventario';

const insumo = (stockFisico: number): Insumo => ({
  id: 'ins-1',
  sku: 'ANEST-01',
  nombre: 'Anestesia local',
  categoria: 'ANESTESIA',
  unidadMedida: 'CARTUCHO',
  stockFisico,
  stockComprometido: 0,
  stockDisponibleReal: stockFisico,
  stockMinimo: 2,
  alertaReposicion: false,
});

function renderFormulario(stockFisico: number, opciones?: {
  guardando?: boolean;
  error?: string | null;
  onGuardar?: (payload: ReponerInsumoRequest) => void;
  onCerrar?: () => void;
}) {
  const onGuardar = opciones?.onGuardar ?? vi.fn();
  const onCerrar = opciones?.onCerrar ?? vi.fn();
  render(
    <FormReposicion
      insumo={insumo(stockFisico)}
      guardando={opciones?.guardando ?? false}
      error={opciones?.error ?? null}
      onGuardar={onGuardar}
      onCerrar={onCerrar}
    />,
  );
  return { onGuardar, onCerrar };
}

afterEach(cleanup);

describe('FormReposicion', () => {
  it.each([
    [1, 'cartucho'],
    [2, 'cartuchos'],
  ])('presenta la unidad en singular o plural para stock %i', (stock, unidad) => {
    renderFormulario(stock);

    expect(screen.getByText(/Stock físico actual:/)).toHaveTextContent(
      `Stock físico actual: ${stock} ${unidad}`,
    );
  });

  it('rechaza cantidades cero o fraccionarias y no envía una reposición inválida', async () => {
    const user = userEvent.setup();
    const { onGuardar } = renderFormulario(2);
    const cantidad = screen.getByLabelText('Cantidad recibida');

    fireEvent.change(cantidad, { target: { value: '0' } });
    expect(screen.getByText('La cantidad debe ser un número entero mayor a 0.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Guardar reposición' })).toBeDisabled();

    fireEvent.change(cantidad, { target: { value: '1.5' } });
    expect(screen.getByRole('button', { name: 'Guardar reposición' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onGuardar).not.toHaveBeenCalled();
  });

  it('muestra el saldo proyectado y envía una cantidad válida con motivo predeterminado', async () => {
    const user = userEvent.setup();
    const onGuardar = vi.fn();
    renderFormulario(2, { onGuardar });

    await user.type(screen.getByLabelText('Cantidad recibida'), '3');
    expect(screen.getByText('5', { selector: 'strong.text-emerald-700' })).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Motivo'));
    await user.click(screen.getByRole('button', { name: 'Guardar reposición' }));

    expect(onGuardar).toHaveBeenCalledWith({ cantidad: 3, motivo: 'Reposición' });
  });

  it('expone el error del servidor y mantiene deshabilitado el envío durante la petición', () => {
    const { onCerrar } = renderFormulario(1, {
      guardando: true,
      error: 'No se pudo registrar la reposición.',
    });

    expect(screen.getByText('No se pudo registrar la reposición.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Guardar reposición' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(onCerrar).toHaveBeenCalledOnce();
  });
});
