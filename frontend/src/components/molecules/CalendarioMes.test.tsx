import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CalendarioMes from './CalendarioMes';

describe('CalendarioMes', () => {
  const fechaLaboral = '2099-12-15';
  const diaLaboral = new Date(`${fechaLaboral}T00:00:00Z`).getUTCDay();

  afterEach(cleanup);

  it('deshabilita los días en que el especialista no atiende', () => {
    render(
      <CalendarioMes
        fechaSeleccionada={fechaLaboral}
        onSeleccionarFecha={vi.fn()}
        diasLaborales={[diaLaboral]}
      />,
    );

    expect(
      screen.getByRole('button', { name: /16 de diciembre de 2099, especialista no atiende/i }),
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: /15 de diciembre de 2099/i }),
    ).toBeEnabled();
  });

  it('permite elegir un día laboral y notifica la fecha seleccionada', () => {
    const onSeleccionarFecha = vi.fn();
    render(
      <CalendarioMes
        fechaSeleccionada={fechaLaboral}
        onSeleccionarFecha={onSeleccionarFecha}
        diasLaborales={[diaLaboral]}
        citasPorFecha={{ [fechaLaboral]: 2 }}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /15 de diciembre de 2099, 2 citas/i }));

    expect(onSeleccionarFecha).toHaveBeenCalledWith(fechaLaboral);
  });

  it('marca hoy, bloquea fechas anteriores y selecciona la fecha de hoy', () => {
    const onSeleccionarFecha = vi.fn();
    const fechaHoy = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Guayaquil',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    const [anio, mes, dia] = fechaHoy.split('-').map(Number);
    const fechaAyer = new Date(Date.UTC(anio, mes - 1, dia - 1));
    const etiquetaAyer = new Intl.DateTimeFormat('es-EC', {
      timeZone: 'UTC',
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })
      .format(fechaAyer);

    render(
      <CalendarioMes
        fechaSeleccionada={fechaHoy}
        onSeleccionarFecha={onSeleccionarFecha}
      />,
    );

    expect(screen.getByRole('button', { name: new RegExp(etiquetaAyer, 'i') })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Hoy' }));
    expect(onSeleccionarFecha).toHaveBeenCalledWith(fechaHoy);
  });

  it('navega entre meses y actualiza el mes al seleccionar una celda contigua', () => {
    const onCambioMesVisible = vi.fn();
    const onSeleccionarFecha = vi.fn();
    render(
      <CalendarioMes
        fechaSeleccionada="2099-01-15"
        onSeleccionarFecha={onSeleccionarFecha}
        onCambioMesVisible={onCambioMesVisible}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Mes anterior' }));
    expect(screen.getByRole('heading', { name: 'Diciembre 2098' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Mes siguiente' }));
    expect(screen.getByRole('heading', { name: 'Enero 2099' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /31 de diciembre de 2098/ }));

    expect(onSeleccionarFecha).toHaveBeenCalledWith('2098-12-31');
    expect(onCambioMesVisible).toHaveBeenLastCalledWith(2098, 12);
    expect(screen.getByRole('heading', { name: 'Diciembre 2098' })).toBeInTheDocument();
    expect(screen.queryByText('Sin jornada del especialista')).not.toBeInTheDocument();
  });
});
