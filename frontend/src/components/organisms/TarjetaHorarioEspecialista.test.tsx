import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EspecialistaAdministrable } from '../../types/admin';
import TarjetaHorarioEspecialista from './TarjetaHorarioEspecialista';

const especialista: EspecialistaAdministrable = {
  id: 'especialista-1',
  registroProfesional: 'MSP-OD-10248',
  nombreCompleto: 'Dra. Camila Morales',
  especialidad: 'Odontología general',
  sillonOCabina: 'Sillón 1',
  horarioLaboral: { dias: [1, 2, 3, 4, 5], inicio: '08:30', fin: '17:30' },
  activo: true,
};

afterEach(cleanup);

describe('TarjetaHorarioEspecialista', () => {
  it('permite a recepción actualizar la jornada y no expone controles de especialistas', async () => {
    const onGuardarHorario = vi.fn().mockResolvedValue(undefined);
    const { rerender } = render(
      <TarjetaHorarioEspecialista
        especialista={especialista}
        puedeEditarHorario
        puedeGestionarEspecialistas={false}
        onGuardarHorario={onGuardarHorario}
        onAlternarActivo={vi.fn()}
      />,
    );

    const guardar = screen.getByRole('button', { name: 'Guardar horario' });
    expect(guardar).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Retirar' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Sáb' }));
    fireEvent.change(screen.getByLabelText('Hora de inicio de Dra. Camila Morales'), {
      target: { value: '09:00' },
    });
    fireEvent.click(guardar);

    await waitFor(() =>
      expect(onGuardarHorario).toHaveBeenCalledWith({
        dias: [1, 2, 3, 4, 5, 6],
        inicio: '09:00',
        fin: '17:30',
      }),
    );

    const horarioActualizado = {
      ...especialista,
      horarioLaboral: { dias: [1, 2, 3, 4, 5, 6], inicio: '09:00', fin: '17:30' },
    };
    rerender(
      <TarjetaHorarioEspecialista
        key={`${horarioActualizado.id}-${horarioActualizado.horarioLaboral.dias.join(',')}-${horarioActualizado.horarioLaboral.inicio}-${horarioActualizado.horarioLaboral.fin}`}
        especialista={horarioActualizado}
        puedeEditarHorario
        puedeGestionarEspecialistas={false}
        onGuardarHorario={onGuardarHorario}
        onAlternarActivo={vi.fn()}
      />,
    );
    await waitFor(() => expect(screen.getByRole('button', { name: 'Guardar horario' })).toBeDisabled());
  });

  it('muestra la jornada en modo de solo lectura cuando no hay permiso para editarla', () => {
    render(
      <TarjetaHorarioEspecialista
        especialista={especialista}
        puedeEditarHorario={false}
        puedeGestionarEspecialistas={false}
        onGuardarHorario={vi.fn()}
        onAlternarActivo={vi.fn()}
      />,
    );

    expect(screen.getByText('Horario laboral')).toBeInTheDocument();
    expect(screen.getByText('Lun, Mar, Mié, Jue, Vie · 08:30–17:30')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Guardar horario' })).not.toBeInTheDocument();
  });

  it('muestra el control de baja solo a quien administra especialistas', () => {
    const onAlternarActivo = vi.fn().mockResolvedValue(undefined);
    const { rerender } = render(
      <TarjetaHorarioEspecialista
        especialista={especialista}
        puedeEditarHorario={false}
        puedeGestionarEspecialistas
        onGuardarHorario={vi.fn()}
        onAlternarActivo={onAlternarActivo}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Retirar' }));
    expect(onAlternarActivo).toHaveBeenCalledOnce();

    const inactivo = { ...especialista, activo: false };
    rerender(
      <TarjetaHorarioEspecialista
        especialista={inactivo}
        puedeEditarHorario={false}
        puedeGestionarEspecialistas
        onGuardarHorario={vi.fn()}
        onAlternarActivo={onAlternarActivo}
      />,
    );
    expect(screen.getAllByText('Inactivo').length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: 'Reactivar' }).length).toBeGreaterThan(0);
  });
});
