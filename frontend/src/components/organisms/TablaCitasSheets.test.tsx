import { cleanup, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import TablaCitasSheets from './TablaCitasSheets';
import type { CitaResumen } from '../../types/agenda';

const { descargarCsvCitasMock } = vi.hoisted(() => ({ descargarCsvCitasMock: vi.fn() }));

vi.mock('../../utils/periodos', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../utils/periodos')>()),
  descargarCsvCitas: descargarCsvCitasMock,
}));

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

beforeEach(() => {
  descargarCsvCitasMock.mockClear();
});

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

  it('filtra por especialista y servicio y ordena sin botón de densidad', async () => {
    const user = userEvent.setup();
    render(<TablaCitasSheets citas={CITAS_PRUEBA} nombreExportacion="agenda" />);

    await user.selectOptions(screen.getByLabelText('Filtrar por especialista'), 'esp-2');
    expect(screen.queryByText('Laura Gómez')).not.toBeInTheDocument();
    expect(screen.getByText('Carlos Andrade')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Filtrar por servicio'), 'srv-2');
    expect(screen.getAllByText('Endodoncia')).toHaveLength(2);
    await user.selectOptions(screen.getByLabelText('Filtrar por servicio'), 'srv-1');
    expect(screen.getByText('Ninguna cita coincide con los filtros aplicados.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Limpiar/i }));
    await user.click(screen.getByRole('button', { name: /Código/i }));
    let rows = screen.getAllByRole('row');
    expect(rows[1]).toHaveTextContent('CITA-001');
    expect(rows[2]).toHaveTextContent('CITA-002');
    await user.click(screen.getByRole('button', { name: /Código/i }));
    rows = screen.getAllByRole('row');
    expect(rows[1]).toHaveTextContent('CITA-002');
    expect(rows[2]).toHaveTextContent('CITA-001');

    expect(screen.queryByRole('button', { name: 'Compacta' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cómoda' })).not.toBeInTheDocument();
  });

  it('ordena por paciente, servicio, especialista y estado', async () => {
    const user = userEvent.setup();
    render(<TablaCitasSheets citas={CITAS_PRUEBA} nombreExportacion="agenda" />);

    const filas = () => screen.getAllByRole('row');
    await user.click(screen.getByRole('button', { name: /Paciente/i }));
    expect(filas()[1]).toHaveTextContent('Carlos Andrade');
    await user.click(screen.getByRole('button', { name: /Servicio/i }));
    expect(filas()[1]).toHaveTextContent('Endodoncia');
    await user.click(screen.getByRole('button', { name: /Especialista/i }));
    expect(filas()[1]).toHaveTextContent('Dr. Mateo Paredes');
    await user.click(screen.getByRole('button', { name: /Estado/i }));
    expect(filas()[1]).toHaveTextContent('Completada');
  });

  it('exporta las citas visibles y presenta acciones solo cuando se proporcionan', async () => {
    const user = userEvent.setup();
    const renderAcciones = vi.fn(() => <button type="button">Abrir cita</button>);
    render(
      <TablaCitasSheets
        citas={CITAS_PRUEBA}
        nombreExportacion="citamed-agenda"
        renderAcciones={renderAcciones}
      />,
    );

    expect(screen.getAllByRole('button', { name: 'Abrir cita' })).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Exportar CSV' }));
    expect(descargarCsvCitasMock).toHaveBeenCalledWith(CITAS_PRUEBA, 'citamed-agenda');
    expect(renderAcciones).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Reservadas:')).toBeInTheDocument();
    expect(screen.getByText('Completadas:')).toBeInTheDocument();
  });

  it('deshabilita la exportación y muestra el estado vacío cuando no hay citas', () => {
    render(<TablaCitasSheets citas={[]} nombreExportacion="agenda-vacia" />);

    expect(screen.getByRole('button', { name: 'Exportar CSV' })).toBeDisabled();
    expect(screen.getByText('Ninguna cita coincide con los filtros aplicados.')).toBeInTheDocument();
    expect(screen.getByText(/citas en el período/)).toHaveTextContent('Mostrando 0 de 0 citas en el período');
  });
});
