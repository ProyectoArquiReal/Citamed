import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import SelectorPeriodo from './SelectorPeriodo';
import { obtenerRangoAnio, obtenerRangoMes, obtenerRangoSemanaIso } from '../../utils/periodos';

const rango = { desde: '2026-01-15', hasta: '2026-01-15' };

afterEach(cleanup);

function renderSelector(tipo: 'dia' | 'semana' | 'mes' | 'anio' | 'rango' = 'dia', cargando = false) {
  const onCambiarPeriodo = vi.fn();
  const onRecargar = vi.fn();
  render(
    <SelectorPeriodo
      tipo={tipo}
      rango={rango}
      cargando={cargando}
      onCambiarPeriodo={onCambiarPeriodo}
      onRecargar={onRecargar}
    />,
  );
  return { onCambiarPeriodo, onRecargar };
}

describe('SelectorPeriodo', () => {
  it('calcula el rango inicial apropiado al cambiar a cada granularidad', () => {
    const { onCambiarPeriodo } = renderSelector();
    fireEvent.click(screen.getByRole('tab', { name: 'Día' }));
    expect(onCambiarPeriodo).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('tab', { name: 'Semana' }));
    expect(onCambiarPeriodo).toHaveBeenLastCalledWith('semana', obtenerRangoSemanaIso(2026, 3));
    fireEvent.click(screen.getByRole('tab', { name: 'Mes' }));
    expect(onCambiarPeriodo).toHaveBeenLastCalledWith('mes', obtenerRangoMes(2026, 1));
    fireEvent.click(screen.getByRole('tab', { name: 'Año' }));
    expect(onCambiarPeriodo).toHaveBeenLastCalledWith('anio', obtenerRangoAnio(2026));
    fireEvent.click(screen.getByRole('tab', { name: 'Rango' }));
    expect(onCambiarPeriodo).toHaveBeenLastCalledWith('rango', { desde: '2026-01-15', hasta: '2026-01-29' });
  });

  it('cambia granularidad, navega días y admite fecha vacía sin emitir un rango', () => {
    const { onCambiarPeriodo, onRecargar } = renderSelector();

    fireEvent.click(screen.getByRole('tab', { name: 'Día' }));
    expect(onCambiarPeriodo).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Período anterior' }));
    expect(onCambiarPeriodo).toHaveBeenLastCalledWith('dia', { desde: '2026-01-14', hasta: '2026-01-14' });
    fireEvent.click(screen.getByRole('button', { name: 'Período siguiente' }));
    expect(onCambiarPeriodo).toHaveBeenLastCalledWith('dia', { desde: '2026-01-16', hasta: '2026-01-16' });
    fireEvent.change(screen.getByLabelText('Seleccionar día'), { target: { value: '' } });
    expect(onCambiarPeriodo).toHaveBeenCalledTimes(2);
    fireEvent.change(screen.getByLabelText('Seleccionar día'), { target: { value: '2026-02-03' } });
    expect(onCambiarPeriodo).toHaveBeenLastCalledWith('dia', { desde: '2026-02-03', hasta: '2026-02-03' });
    fireEvent.click(screen.getByRole('button', { name: 'Actual' }));
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar citas' }));
    expect(onCambiarPeriodo).toHaveBeenCalledTimes(4);
    expect(onRecargar).toHaveBeenCalledOnce();
  });

  it('calcula y permite seleccionar semanas ISO y sus años', () => {
    const { onCambiarPeriodo } = renderSelector('semana');

    fireEvent.change(screen.getByLabelText('Seleccionar semana'), { target: { value: '4' } });
    expect(onCambiarPeriodo).toHaveBeenLastCalledWith('semana', obtenerRangoSemanaIso(2026, 4));
    fireEvent.change(screen.getByLabelText('Seleccionar año de la semana'), { target: { value: '2025' } });
    expect(onCambiarPeriodo).toHaveBeenLastCalledWith('semana', obtenerRangoSemanaIso(2025, 3));
    fireEvent.click(screen.getByRole('button', { name: 'Período anterior' }));
    expect(onCambiarPeriodo).toHaveBeenLastCalledWith('semana', obtenerRangoSemanaIso(2026, 2));
    fireEvent.click(screen.getByRole('button', { name: 'Período siguiente' }));
    expect(onCambiarPeriodo).toHaveBeenLastCalledWith('semana', obtenerRangoSemanaIso(2026, 4));
    fireEvent.click(screen.getByRole('button', { name: 'Actual' }));
    expect(onCambiarPeriodo).toHaveBeenLastCalledWith('semana', expect.objectContaining({ desde: expect.any(String), hasta: expect.any(String) }));
  });

  it('maneja límites al navegar meses y permite elegir mes y año', () => {
    const { onCambiarPeriodo } = renderSelector('mes');
    fireEvent.click(screen.getByRole('button', { name: 'Período anterior' }));
    expect(onCambiarPeriodo).toHaveBeenLastCalledWith('mes', obtenerRangoMes(2025, 12));
    fireEvent.click(screen.getByRole('button', { name: 'Período siguiente' }));
    expect(onCambiarPeriodo).toHaveBeenLastCalledWith('mes', obtenerRangoMes(2026, 2));
    fireEvent.change(screen.getByLabelText('Seleccionar mes'), { target: { value: '6' } });
    expect(onCambiarPeriodo).toHaveBeenLastCalledWith('mes', obtenerRangoMes(2026, 6));
    fireEvent.change(screen.getByLabelText('Seleccionar año del mes'), { target: { value: '2027' } });
    expect(onCambiarPeriodo).toHaveBeenLastCalledWith('mes', obtenerRangoMes(2027, 1));
    fireEvent.click(screen.getByRole('button', { name: 'Actual' }));
    expect(onCambiarPeriodo).toHaveBeenLastCalledWith('mes', expect.objectContaining({ desde: expect.any(String), hasta: expect.any(String) }));
  });

  it('navega y selecciona años completos', () => {
    const { onCambiarPeriodo } = renderSelector('anio');
    fireEvent.click(screen.getByRole('button', { name: 'Período anterior' }));
    expect(onCambiarPeriodo).toHaveBeenLastCalledWith('anio', obtenerRangoAnio(2025));
    fireEvent.click(screen.getByRole('button', { name: 'Período siguiente' }));
    expect(onCambiarPeriodo).toHaveBeenLastCalledWith('anio', obtenerRangoAnio(2027));
    fireEvent.change(screen.getByLabelText('Seleccionar año'), { target: { value: '2024' } });
    expect(onCambiarPeriodo).toHaveBeenLastCalledWith('anio', obtenerRangoAnio(2024));
    fireEvent.click(screen.getByRole('button', { name: 'Actual' }));
    expect(onCambiarPeriodo).toHaveBeenCalledTimes(4);
  });

  it('mantiene el rango válido al cambiar sus límites y permite volver al rango actual', () => {
    const { onCambiarPeriodo } = renderSelector('rango');
    expect(screen.queryByRole('button', { name: 'Período anterior' })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Fecha desde'), { target: { value: '2026-02-01' } });
    expect(onCambiarPeriodo).toHaveBeenLastCalledWith('rango', { desde: '2026-02-01', hasta: '2026-02-01' });
    fireEvent.change(screen.getByLabelText('Fecha hasta'), { target: { value: '2026-02-15' } });
    expect(onCambiarPeriodo).toHaveBeenLastCalledWith('rango', { desde: '2026-01-15', hasta: '2026-02-15' });
    fireEvent.click(screen.getByRole('button', { name: 'Actual' }));
    expect(onCambiarPeriodo).toHaveBeenLastCalledWith('rango', expect.objectContaining({ desde: expect.any(String), hasta: expect.any(String) }));
  });

  it('deshabilita controles de navegación y recarga durante la carga', () => {
    renderSelector('dia', true);
    expect(screen.getByRole('button', { name: 'Período anterior' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Período siguiente' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Actual' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Actualizar citas' })).toBeDisabled();
  });
});
