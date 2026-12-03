import { cleanup, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import TablaCitasSheets from './TablaCitasSheets';
import type { CitaResumen } from '../../types/agenda';

const CITAS_PRUEBA: CitaResumen[] = [
  {
    id: 'c-1',
    codigo: 'CITA-001',
    fechaInicio: '2026-12-01T09:00:00-05:00',
    fechaFin: '2026-12-01T09:30:00-05:00',
    pacienteNombre: 'Laura Gómez',
    pacienteTelefono: '+593991112222',
    pacienteDocumento: '1710001111',
    estado: 'RESERVADA',
    servicio: { id: 'srv-1', nombre: 'Valoración Inicial', tipo: 'VALORACION' },
    especialista: { id: 'esp-1', nombreCompleto: 'Dra. Camila Morales' },
  },
  {
    id: 'c-2',
    codigo: 'CITA-002',
    fechaInicio: '2026-12-02T11:00:00-05:00',
    fechaFin: '2026-12-02T12:00:00-05:00',
    pacienteNombre: 'Carlos Andrade',
    pacienteTelefono: '+593993334444',
    pacienteDocumento: null,
    estado: 'COMPLETADA',
    servicio: { id: 'srv-2', nombre: 'Endodoncia', tipo: 'PROCEDIMIENTO' },
    especialista: { id: 'esp-2', nombreCompleto: 'Dr. Mateo Paredes' },
  },
];

afterEach(cleanup);

describe('TablaCitasSheets', () => {
  it('filtra citas por búsqueda instantánea y por estado', async () => {
    const user = userEvent.setup();
    render(
      <TablaCitasSheets
        citas={CITAS_PRUEBA}
        nombreExportacion="test-agenda"
      />,
    );

    expect(screen.getByText('Laura Gómez')).toBeInTheDocument();
    expect(screen.getByText('Carlos Andrade')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Filtrar citas en la tabla'), 'Endodoncia');
    expect(screen.queryByText('Laura Gómez')).not.toBeInTheDocument();
    expect(screen.getByText('Carlos Andrade')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Limpiar/i }));
    expect(screen.getByText('Laura Gómez')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Filtrar por estado'), 'RESERVADA');
    expect(screen.getByText('Laura Gómez')).toBeInTheDocument();
    expect(screen.queryByText('Carlos Andrade')).not.toBeInTheDocument();
  });
});
