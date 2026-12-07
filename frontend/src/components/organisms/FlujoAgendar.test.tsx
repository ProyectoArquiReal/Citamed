import { cleanup, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import FlujoAgendar from './FlujoAgendar';
import {
  ConflictoAgendaError,
  crearCita,
  listarCitasPorFecha,
  listarCitasPorRango,
  listarEspecialistas,
  listarServicios,
} from '../../services/citasService';
import { listarInsumos, obtenerReceta } from '../../services/inventarioService';
import { ESPECIALISTAS_MOCK, SERVICIOS_MOCK } from '../../mocks/agendaMock';
import type { CitaResumen } from '../../types/agenda';

vi.mock('../../services/citasService', () => ({
  ConflictoAgendaError: class ConflictoAgendaError extends Error {
    constructor(message: string) {
      super(message);
      this.name = 'ConflictoAgendaError';
    }
  },
  USANDO_MOCKS: false,
  crearCita: vi.fn(),
  listarCitasPorFecha: vi.fn(),
  listarCitasPorRango: vi.fn().mockResolvedValue([]),
  listarEspecialistas: vi.fn(),
  listarServicios: vi.fn(),
}));

vi.mock('../../services/inventarioService', () => ({
  listarInsumos: vi.fn(),
  obtenerReceta: vi.fn(),
}));

vi.mock('../../utils/fechas', () => ({
  construirFechaInicioIso: (fecha: string, hora: string) => `${fecha}T${hora}:00-05:00`,
  formatearFechaCorta: (fecha: string) => {
    const [anio, mes, dia] = fecha.split('-');
    return `${dia}/${mes}/${anio}`;
  },
  obtenerFechasProximosDias: () => [
    '2026-12-01',
    '2026-12-02',
    '2026-12-03',
    '2026-12-04',
    '2026-12-05',
  ],
}));

const citaConfirmada: CitaResumen = {
  id: 'cita-001',
  codigo: 'CITA-001',
  fechaInicio: '2026-12-02T09:30:00-05:00',
  fechaFin: '2026-12-02T10:00:00-05:00',
  pacienteNombre: 'Ana Pérez',
  pacienteTelefono: '+593999123456',
  pacienteDocumento: '1712345678',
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

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

beforeEach(() => {
  vi.mocked(listarServicios).mockResolvedValue(SERVICIOS_MOCK);
  vi.mocked(listarEspecialistas).mockResolvedValue(ESPECIALISTAS_MOCK);
  vi.mocked(listarInsumos).mockResolvedValue([
    {
      id: 'ins-001',
      nombre: 'Resina compuesta',
      unidadMedida: 'unidad',
      stockFisico: 10,
      stockComprometido: 2,
      stockDisponibleReal: 8,
      stockMinimo: 3,
      esCritico: true,
    },
  ]);
  vi.mocked(obtenerReceta).mockResolvedValue([
    { insumoId: 'ins-001', nombre: 'Resina compuesta', cantidadRequerida: 1 },
  ]);
  vi.mocked(listarCitasPorFecha).mockResolvedValue([]);
  vi.mocked(crearCita).mockResolvedValue(citaConfirmada);
});

async function completarHastaPaso3(
  user: ReturnType<typeof userEvent.setup>,
  documento?: string,
) {
  await user.click(
    await screen.findByRole('button', { name: /Valoración Odontológica Inicial/ }),
  );
  await user.click(
    screen.getByRole('button', { name: 'Continuar' }),
  );

  await user.type(screen.getByLabelText('Nombre completo *'), '  Ana Pérez  ');
  await user.type(screen.getByLabelText('Teléfono *'), '999123456');
  if (documento) {
    await user.type(screen.getByLabelText('Documento de identidad (opcional)'), documento);
  }
  await user.click(
    screen.getByRole('button', { name: 'Continuar' }),
  );

  await user.click(screen.getByRole('button', { name: '02/12/2026' }));
  await user.click(screen.getByRole('button', { name: /Dr\. Carlos Mendoza/ }));
    expect(
      screen.getByRole('button', { name: '05/12/2026, especialista no atiende' }),
    ).toBeDisabled();
  const botonHora = await screen.findByRole('button', { name: '09:30' });
  await waitFor(() => expect(botonHora).toBeEnabled());
  await user.click(botonHora);
}

describe('FlujoAgendar', () => {
  it('permite completar los 3 pasos (Servicio -> Paciente -> Agenda) y reiniciar el flujo', async () => {
    const user = userEvent.setup();
    render(<FlujoAgendar />);

    expect(await screen.findByText('$25.00 · 30 min')).toBeInTheDocument();
    await completarHastaPaso3(user, '1712345678');
    await user.click(screen.getByRole('button', { name: 'Confirmar cita' }));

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
    expect(
      await screen.findByRole('heading', { name: 'Selecciona un servicio clínico' }),
    ).toBeInTheDocument();
  }, 15_000);

  it('bloquea horarios ocupados en el Paso 3 cuando existen citas activas', async () => {
    vi.mocked(listarCitasPorFecha).mockResolvedValue([citaConfirmada]);
    const user = userEvent.setup();
    render(<FlujoAgendar />);

    await user.click(
      await screen.findByRole('button', { name: /Valoración Odontológica Inicial/ }),
    );
    await user.click(
      screen.getByRole('button', { name: 'Continuar' }),
    );
    await user.type(screen.getByLabelText('Nombre completo *'), 'Ana Pérez');
    await user.type(screen.getByLabelText('Teléfono *'), '999123456');
    await user.click(
      screen.getByRole('button', { name: 'Continuar' }),
    );
    await user.click(screen.getByRole('button', { name: '02/12/2026' }));
    await user.click(screen.getByRole('button', { name: /Dr\. Carlos Mendoza/ }));

    const botonOcupado = await screen.findByRole('button', { name: '09:30, horario ocupado' });
    expect(botonOcupado).toBeDisabled();
  });

  it('refleja citas activas por especialista en el calendario y precarga el mes siguiente', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 1, 12));
    const user = userEvent.setup();
    const citaCalendario: CitaResumen = {
      ...citaConfirmada,
      fechaInicio: '2026-12-04T09:30:00-05:00',
      fechaFin: '2026-12-04T10:00:00-05:00',
    };
    const citaOtroEspecialista: CitaResumen = {
      ...citaCalendario,
      id: 'cita-002',
      codigo: 'CITA-002',
      especialista: { id: 'esp-002', nombreCompleto: 'Dra. Valeria Paredes' },
    };
    const citaCancelada: CitaResumen = {
      ...citaCalendario,
      id: 'cita-003',
      codigo: 'CITA-003',
      estado: 'CANCELADA',
    };
    vi.mocked(listarCitasPorRango).mockResolvedValue([
      citaCalendario,
      citaOtroEspecialista,
      citaCancelada,
    ]);
    render(<FlujoAgendar />);

    await user.click(
      await screen.findByRole('button', { name: /Valoración Odontológica Inicial/ }),
    );
    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    await user.type(screen.getByLabelText('Nombre completo *'), 'Ana Pérez');
    await user.type(screen.getByLabelText('Teléfono *'), '999123456');
    await user.click(
      screen.getByRole('button', { name: 'Continuar' }),
    );
    await user.click(screen.getByRole('button', { name: /Dr\. Carlos Mendoza/ }));

    const diaConCita = await screen.findByRole('button', {
      name: /viernes, 4 de diciembre de 2026, 1 citas/i,
    });
    expect(diaConCita).toBeEnabled();
    expect(listarCitasPorRango).toHaveBeenCalledWith('2026-12-01', '2026-12-31');

    await user.click(screen.getByRole('button', { name: /jueves, 3 de diciembre de 2026/i }));
    expect(await screen.findByRole('button', { name: '03/12/2026' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await user.click(screen.getByRole('button', { name: 'Mes siguiente' }));
    await waitFor(() =>
      expect(listarCitasPorRango).toHaveBeenCalledWith('2027-01-01', '2027-01-31'),
    );
  });

  it('permite reintentar la consulta de disponibilidad si listarCitasPorFecha falla', async () => {
    vi.mocked(listarCitasPorFecha)
      .mockRejectedValueOnce(new Error('Sin conexión'))
      .mockResolvedValueOnce([]);
    const user = userEvent.setup();
    render(<FlujoAgendar />);

    await user.click(
      await screen.findByRole('button', { name: /Valoración Odontológica Inicial/ }),
    );
    await user.click(
      screen.getByRole('button', { name: 'Continuar' }),
    );
    await user.type(screen.getByLabelText('Nombre completo *'), 'Ana Pérez');
    await user.type(screen.getByLabelText('Teléfono *'), '999123456');
    await user.click(
      screen.getByRole('button', { name: 'Continuar' }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudo consultar la agenda de esta fecha',
    );
    await user.click(screen.getByRole('button', { name: 'Reintentar consulta' }));
    await user.click(screen.getByRole('button', { name: /Dr\. Carlos Mendoza/ }));
    expect(await screen.findByRole('button', { name: '09:30' })).toBeEnabled();
  });

  it('muestra el mensaje de conflicto de agenda o stock que entrega la API', async () => {
    vi.mocked(crearCita).mockRejectedValue(new ConflictoAgendaError('Stock insuficiente'));
    const user = userEvent.setup();

    render(<FlujoAgendar />);
    await completarHastaPaso3(user);
    await user.click(screen.getByRole('button', { name: 'Confirmar cita' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Stock insuficiente');
    expect(screen.queryByText('Comprobante de cita')).not.toBeInTheDocument();
  });

  it('muestra error genérico si falla el registro por error inesperado', async () => {
    vi.mocked(crearCita).mockRejectedValue(new Error('Error de red'));
    const user = userEvent.setup();

    render(<FlujoAgendar />);
    await completarHastaPaso3(user);
    await user.click(screen.getByRole('button', { name: 'Confirmar cita' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudo registrar la cita. Verifica la conexión con el servidor.',
    );
  });

  it('marca los procedimientos como no verificados si falla la consulta de insumos', async () => {
    vi.mocked(listarInsumos).mockRejectedValue(new Error('Sin inventario'));
    render(<FlujoAgendar />);

    expect((await screen.findAllByText('Stock no verificado')).length).toBeGreaterThan(0);
  });

  it('muestra alerta si no se pueden cargar los catálogos iniciales', async () => {
    vi.mocked(listarServicios).mockRejectedValue(new Error('API caída'));
    render(<FlujoAgendar />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudieron cargar los servicios y especialistas.',
    );
  });

  it('impide avanzar si los datos del paciente están incompletos y permite volver entre pasos', async () => {
    const user = userEvent.setup();
    render(<FlujoAgendar />);

    await user.click(
      await screen.findByRole('button', { name: /Valoración Odontológica Inicial/ }),
    );
    await user.click(
      screen.getByRole('button', { name: 'Continuar' }),
    );

    expect(
      screen.getByRole('button', { name: 'Continuar' }),
    ).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Cambiar servicio' }));
    expect(
      screen.getByRole('heading', { name: 'Selecciona un servicio clínico' }),
    ).toBeInTheDocument();
  });

  it('muestra prefijo fijo +593, normaliza 09XXXXXXXX y valida celulares ecuatorianos', async () => {
    const user = userEvent.setup();
    render(<FlujoAgendar />);

    await user.click(
      await screen.findByRole('button', { name: /Valoración Odontológica Inicial/ }),
    );
    await user.click(
      screen.getByRole('button', { name: 'Continuar' }),
    );

    expect(screen.getByLabelText('Código de país Ecuador +593')).toHaveTextContent('+593');

    const nombreInput = screen.getByLabelText('Nombre completo *');
    const telefonoInput = screen.getByLabelText('Teléfono *');
    const botonContinuar = screen.getByRole('button', {
      name: 'Continuar',
    });

    await user.type(nombreInput, 'Ana Pérez');
    await user.type(telefonoInput, '812345678');
    expect(botonContinuar).toBeDisabled();
    expect(
      screen.getByText('Ingresa 9 dígitos celulares iniciando en 9 (sin +593 ni 0 inicial).'),
    ).toBeInTheDocument();

    await user.clear(telefonoInput);
    await user.type(telefonoInput, '0987654321');
    expect(telefonoInput).toHaveValue('987654321');
    expect(botonContinuar).toBeEnabled();
  });
});
