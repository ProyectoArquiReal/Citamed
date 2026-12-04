import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import TablaInventario from './TablaInventario';
import type { Insumo } from '../../types/inventario';

const insumos: Insumo[] = [
  {
    id: 'ins-01', sku: 'ANEST-01', nombre: 'Anestesia local', categoria: 'ANESTESIA',
    unidadMedida: 'CARTUCHO', stockFisico: 12, stockComprometido: 9,
    stockDisponibleReal: 3, stockMinimo: 5, alertaReposicion: true, esCritico: true,
  },
  {
    id: 'ins-02', nombre: 'Mascarillas', unidadMedida: 'CAJA',
    stockFisico: 20, stockComprometido: 2, stockDisponibleReal: 18,
    stockMinimo: 5, alertaReposicion: false,
  },
];

afterEach(cleanup);

describe('TablaInventario', () => {
  it('muestra saldos, metadatos y llama las acciones con el insumo correcto', () => {
    const onReponer = vi.fn();
    const onEditar = vi.fn();
    const onEliminar = vi.fn();
    render(
      <TablaInventario
        insumos={insumos}
        onReponer={onReponer}
        onEditar={onEditar}
        onEliminar={onEliminar}
      />,
    );

    expect(screen.getAllByText('Anestesia local')).toHaveLength(2);
    expect(screen.getAllByText('ANEST-01 · CARTUCHO · ANESTESIA')).toHaveLength(1);
    expect(screen.getAllByText('18')).toHaveLength(2);
    expect(screen.getAllByText('Reposición requerida')).toHaveLength(2);
    expect(screen.getAllByText('Suficiente')).toHaveLength(2);
    expect(screen.getAllByText('Disponible')).toHaveLength(2);

    fireEvent.click(screen.getAllByRole('button', { name: 'Reponer' })[0]);
    fireEvent.click(screen.getAllByRole('button', { name: 'Editar Anestesia local' })[0]);
    fireEvent.click(screen.getAllByRole('button', { name: 'Eliminar Anestesia local' })[0]);
    expect(onReponer).toHaveBeenCalledWith(insumos[0]);
    expect(onEditar).toHaveBeenCalledWith(insumos[0]);
    expect(onEliminar).toHaveBeenCalledWith(insumos[0]);
  });

  it('oculta acciones cuando el usuario solo puede consultar y representa una lista vacía', () => {
    const { rerender } = render(<TablaInventario insumos={[insumos[1]]} />);
    expect(screen.queryByRole('columnheader', { name: 'Acciones' })).not.toBeInTheDocument();
    expect(screen.getAllByText('Mascarillas')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: 'Reponer' })).not.toBeInTheDocument();

    rerender(<TablaInventario insumos={[]} />);
    expect(screen.getAllByRole('row')).toHaveLength(1);
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
  });

  it('muestra un indicador discreto cuando el insumo participa en recetas', () => {
    render(
      <TablaInventario
        insumos={[
          {
            ...insumos[0],
            recetasVinculadas: [
              { servicioId: 'srv-002', servicioNombre: 'Profilaxis' },
              { servicioId: 'srv-003', servicioNombre: 'Endodoncia' },
            ],
          },
        ]}
      />,
    );

    expect(screen.getAllByText('En 2 recetas')).toHaveLength(2);
  });
});
