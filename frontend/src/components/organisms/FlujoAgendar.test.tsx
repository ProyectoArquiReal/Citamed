import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import FlujoAgendar from './FlujoAgendar';
import {
  ConflictoAgendaError,
  crearCita,
  listarCitasPorFecha,
  listarEspecialistas,
  listarServicios,
} from '../../services/citasService';
import { ESPECIALISTAS_MOCK, SERVICIOS_MOCK } from '../../mocks/agendaMock';
import type { CitaResumen } from '../../types/agenda';

vi.mock('../../services/citasService', () => ({
  ConflictoAgendaError: class ConflictoAgendaError extends Error {
    constructor(message: string) {
      super(message);
      this.name = 'ConflictoAgendaError';
    }
  },
  crearCita: vi.fn(),
  listarCitasPorFecha: vi.fn(),
  listarEspecialistas: vi.fn(),
  listarServicios: vi.fn(),
}));

vi.mock('../../utils/fechas', () => ({
  construirFechaInicioIso: (fecha: string, hora: string) => `${fecha}T${hora}:00-05:00`,
  formatearFechaCorta: (fecha: string) => {
    const [anio, mes, dia] = fecha.split('-');
    return `${dia}/${mes}/${anio}`;
  },
  obtenerFechasProximosDias: () => ['2026-12-01', '2026-12-02'],
}));

const citaConfirmada: CitaResumen = {
  id: 'cita-001',
  codigo: 'CITA-001',
  fechaInicio: '2026-12-01T09:30:00-05:00',
  fechaFin: '2026-12-01T10:00:00-05:00',
  pacienteNombre: 'Ana Pérez',
  pacienteTelefono: '+593999123456',
  pacienteDocumento: null,
  estado: 'RESERVADA',
  servicio: {
    id: 'srv-001',
    nombre: 'Valoración Odontológica Inicial',
    tipo: 'VALORACION',
  },
  especialista: {
    id: 'esp-001',
    nombreCompleto: 'Dr. Carlos Mendoza',
  },
};

afterEach(cleanup);

beforeEach(() => {
  vi.mocked(listarServicios).mockResolvedValue(SERVICIOS_MOCK);
  vi.mocked(listarEspecialistas).mockResolvedValue(ESPECIALISTAS_MOCK);
  vi.mocked(listarCitasPorFecha).mockResolvedValue([]);
  vi.mocked(crearCita).mockResolvedValue(citaConfirmada);
});

async function avanzarHastaDatosDelPaciente(user: ReturnType<typeof userEvent.setup>) {
  await user.click(
    await screen.findByRole('button', { name: /Valoración Odontológica Inicial/ }),
  );
  await user.click(screen.getByRole('button', { name: 'Continuar' }));
  await user.click(screen.getByRole('button', { name: /Dr\. Carlos Mendoza/ }));
  await user.click(screen.getByRole('button', { name: '02/12/2026' }));
  const botonHora = screen.getByRole('button', { name: '09:30' });
  await waitFor(() => expect(botonHora).toBeEnabled());
  await user.click(botonHora);
  await user.click(screen.getByRole('button', { name: 'Continuar' }));
}

async function enviarDatosDelPaciente(
  user: ReturnType<typeof userEvent.setup>,
  documento?: string,
) {
  await user.type(screen.getByLabelText('Nombre completo *'), '  Ana Pérez  ');
  await user.type(screen.getByLabelText('Teléfono *'), ' +593999123456 ');
  if (documento) {
    await user.type(screen.getByLabelText('Documento de identidad (opcional)'), documento);
  }
  await user.click(screen.getByRole('button', { name: 'Confirmar cita' }));
}

describe('FlujoAgendar', () => {
  it('permite seleccionar un servicio, horario y registrar la cita', async () => {
    const user = userEvent.setup();
    render(<FlujoAgendar />);

    await avanzarHastaDatosDelPaciente(user);
    await enviarDatosDelPaciente(user, '1712345678');

    await screen.findByRole('heading', { name: 'CITA-001' });
    expect(crearCita).toHaveBeenCalledWith({
      fechaInicio: '2026-12-02T09:30:00-05:00',
      pacienteNombre: 'Ana Pérez',
      pacienteTelefono: '+593999123456',
      pacienteDocumento: '1712345678',
      servicioId: 'srv-001',
      especialistaId: 'esp-001',
    });
    expect(screen.getByText('Comprobante de cita')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Agendar otra cita' }));
    expect(await screen.findByRole('heading', { name: /Paso 1: Selecciona/ })).toBeInTheDocument();
    expect(screen.queryByText('02/12/2026')).not.toBeInTheDocument();
  });

  it('usa catálogos de prueba y simula una confirmación si la API no está disponible', async () => {
    vi.mocked(listarServicios).mockRejectedValue(new Error('API no disponible'));
    vi.mocked(listarEspecialistas).mockRejectedValue(new Error('API no disponible'));
    vi.mocked(crearCita).mockRejectedValue(new Error('API no disponible'));
    const user = userEvent.setup();

    render(<FlujoAgendar />);
    expect(await screen.findByText('Modo prueba (mocks de contrato)')).toBeInTheDocument();
    await avanzarHastaDatosDelPaciente(user);
    await enviarDatosDelPaciente(user);

    expect(await screen.findByRole('heading', { name: 'CITA-SIM-01' })).toBeInTheDocument();
    expect(crearCita).toHaveBeenCalledWith(
      expect.not.objectContaining({ pacienteDocumento: expect.anything() }),
    );
  });

  it('muestra el mensaje de conflicto de agenda o stock que entrega la API', async () => {
    vi.mocked(crearCita).mockRejectedValue(new ConflictoAgendaError('Stock insuficiente'));
    const user = userEvent.setup();

    render(<FlujoAgendar />);
    await avanzarHastaDatosDelPaciente(user);
    await enviarDatosDelPaciente(user);

    expect(await screen.findByRole('alert')).toHaveTextContent('Stock insuficiente');
    expect(screen.queryByText('Comprobante de cita')).not.toBeInTheDocument();
  });

  it('muestra un error genérico si falla el registro fuera del modo de prueba', async () => {
    vi.mocked(crearCita).mockRejectedValue(new Error('Error de red'));
    const user = userEvent.setup();

    render(<FlujoAgendar />);
    await avanzarHastaDatosDelPaciente(user);
    await enviarDatosDelPaciente(user);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudo registrar la cita. Verifica la conexión con el servidor.',
    );
  });

  it('mantiene los catálogos de respaldo si la API responde listas vacías', async () => {
    vi.mocked(listarServicios).mockResolvedValue([]);
    vi.mocked(listarEspecialistas).mockResolvedValue([]);

    render(<FlujoAgendar />);
    expect(
      await screen.findByRole('button', { name: /Valoración Odontológica Inicial/ }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Modo prueba (mocks de contrato)')).not.toBeInTheDocument();
  });

  it('no permite pasar a horarios si todavía no se eligió especialista', async () => {
    const user = userEvent.setup();
    render(<FlujoAgendar />);
    await screen.findByRole('button', { name: /Valoración Odontológica Inicial/ });
    await user.click(screen.getByRole('button', { name: /Valoración Odontológica Inicial/ }));
    await user.click(screen.getByRole('button', { name: 'Continuar' }));

    expect(screen.getByText('Especialista')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continuar' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: '3. Paciente' }));
    expect(screen.queryByLabelText('Nombre completo *')).not.toBeInTheDocument();
  });

  it('maneja la carga fallida sin dejar el indicador de carga activo', async () => {
    let rechazarServicios!: (error: Error) => void;
    vi.mocked(listarServicios).mockReturnValue(
      new Promise((_, reject) => {
        rechazarServicios = reject;
      }),
    );
    vi.mocked(listarEspecialistas).mockResolvedValue(ESPECIALISTAS_MOCK);

    render(<FlujoAgendar />);
    expect(screen.getByText('Cargando servicios...')).toBeInTheDocument();
    rechazarServicios(new Error('API no disponible'));
    await waitFor(() => expect(screen.queryByText('Cargando servicios...')).not.toBeInTheDocument());
  });

  it('bloquea el envío si los datos del paciente siguen incompletos', async () => {
    render(<FlujoAgendar />);
    await screen.findByRole('button', { name: /Valoración Odontológica Inicial/ });
    fireEvent.click(screen.getByRole('button', { name: /Valoración Odontológica Inicial/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.click(screen.getByRole('button', { name: /Dr\. Carlos Mendoza/ }));
    fireEvent.click(screen.getByRole('button', { name: '02/12/2026' }));
    const botonHora = screen.getByRole('button', { name: '09:30' });
    await waitFor(() => expect(botonHora).toBeEnabled());
    fireEvent.click(botonHora);
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    const submitButton = screen.getByRole('button', { name: 'Confirmar cita' });
    const form = submitButton.closest('form');
    expect(form).not.toBeNull();
    fireEvent.submit(form!);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Ingresa el nombre completo y un teléfono válido del paciente.',
    );
    expect(crearCita).not.toHaveBeenCalled();
  });
});
