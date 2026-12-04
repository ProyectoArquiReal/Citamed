import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import FormProducto from './FormProducto';
import type { Insumo } from '../../types/inventario';

const producto: Insumo = {
  id: 'ins-01',
  sku: 'GUANTE-M',
  nombre: 'Guantes de nitrilo',
  categoria: 'BIOSEGURIDAD',
  unidadMedida: 'CAJA',
  stockFisico: 20,
  stockComprometido: 3,
  stockDisponibleReal: 17,
  stockMinimo: 5,
  alertaReposicion: false,
  esCritico: true,
};

afterEach(cleanup);

describe('FormProducto', () => {
  it('crea un producto normalizando campos y devuelve los valores numéricos', async () => {
    const user = userEvent.setup();
    const onCrear = vi.fn().mockResolvedValue(undefined);
    const onCerrar = vi.fn();
    render(
      <FormProducto
        guardando={false}
        error={null}
        onCrear={onCrear}
        onActualizar={vi.fn()}
        onCerrar={onCerrar}
      />,
    );

    expect(screen.getByRole('dialog', { name: 'Nuevo producto en inventario' })).toBeInTheDocument();
    await user.type(screen.getByLabelText('SKU / Código *'), ' od-resina-a2 ');
    await user.type(screen.getByLabelText('Nombre del producto *'), '  Resina clínica  ');
    await user.clear(screen.getByLabelText('Categoría'));
    await user.selectOptions(screen.getByLabelText('Unidad de medida *'), 'KIT');
    await user.clear(screen.getByLabelText('Stock mínimo de alerta *'));
    await user.type(screen.getByLabelText('Stock mínimo de alerta *'), '2.5');
    await user.clear(screen.getByLabelText('Stock físico inicial *'));
    await user.type(screen.getByLabelText('Stock físico inicial *'), '8.25');
    await user.click(screen.getByLabelText('Marcar como insumo crítico'));
    await user.click(screen.getByRole('button', { name: 'Crear producto' }));

    await waitFor(() => expect(onCrear).toHaveBeenCalledWith({
      sku: 'OD-RESINA-A2',
      nombre: 'Resina clínica',
      categoria: 'GENERAL',
      unidadMedida: 'KIT',
      stockFisico: 8.25,
      stockMinimo: 2.5,
      esCritico: false,
    }));
    expect(onCerrar).not.toHaveBeenCalled();
  });

  it('edita la ficha sin cambiar SKU ni stock físico y aplica valores por defecto a campos vacíos', async () => {
    const user = userEvent.setup();
    const onActualizar = vi.fn().mockResolvedValue(undefined);
    render(
      <FormProducto
        insumoEditar={producto}
        guardando={false}
        error="No se pudo guardar."
        onCrear={vi.fn()}
        onActualizar={onActualizar}
        onCerrar={vi.fn()}
      />,
    );

    expect(screen.getByRole('dialog', { name: 'Editar producto' })).toBeInTheDocument();
    expect(screen.queryByLabelText('SKU / Código *')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Stock físico inicial *')).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('No se pudo guardar.');
    await user.clear(screen.getByLabelText('Nombre del producto *'));
    await user.type(screen.getByLabelText('Nombre del producto *'), '  Guantes quirúrgicos  ');
    await user.clear(screen.getByLabelText('Categoría'));
    await user.clear(screen.getByLabelText('Stock mínimo de alerta *'));
    await user.type(screen.getByLabelText('Stock mínimo de alerta *'), '4');
    await user.click(screen.getByLabelText('Marcar como insumo crítico'));
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => expect(onActualizar).toHaveBeenCalledWith('ins-01', {
      nombre: 'Guantes quirúrgicos',
      categoria: 'GENERAL',
      unidadMedida: 'CAJA',
      stockMinimo: 4,
      esCritico: false,
    }));
  });

  it('bloquea el cierre y envío mientras guarda y permite cerrar cuando termina', () => {
    const onCerrar = vi.fn();
    const props = {
      guardando: true,
      error: null,
      onCrear: vi.fn().mockResolvedValue(undefined),
      onActualizar: vi.fn().mockResolvedValue(undefined),
      onCerrar,
    };
    const { rerender } = render(<FormProducto {...props} />);
    expect(screen.getByRole('button', { name: 'Cerrar' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Guardando...' })).toBeDisabled();

    rerender(<FormProducto {...props} guardando={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(onCerrar).toHaveBeenCalledOnce();
  });

  it('muestra advertencia en modo edición cuando el insumo está vinculado a recetas', () => {
    render(
      <FormProducto
        insumoEditar={{
          ...producto,
          recetasVinculadas: [
            { servicioId: 'srv-002', servicioNombre: 'Profilaxis y Limpieza Dental' },
          ],
        }}
        guardando={false}
        error={null}
        onCrear={vi.fn()}
        onActualizar={vi.fn()}
        onCerrar={vi.fn()}
      />,
    );

    const nota = screen.getByRole('note');
    expect(nota).toHaveTextContent('Profilaxis y Limpieza Dental');
    expect(nota).toHaveTextContent('Si cambias la unidad de medida');
  });
});
