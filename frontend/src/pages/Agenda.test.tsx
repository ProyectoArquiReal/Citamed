import type { ReactNode } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Agenda from './Agenda';
import type { CitaResumen } from '../types/agenda';

const mocks = vi.hoisted(() => ({
  listarCitasPorFecha: vi.fn(),
  listarCitasPorRango: vi.fn(),
  cambiarEstadoCita: vi.fn(),
  getSession: vi.fn(),
  tienePermisoSesion: vi.fn(),
  permisos: [] as string[],
}));

vi.mock('../services/citasService', () => ({
  USANDO_MOCKS: true,
  listarCitasPorFecha: mocks.listarCitasPorFecha,
  listarCitasPorRango: mocks.listarCitasPorRango,
  cambiarEstadoCita: mocks.cambiarEstadoCita,
  mensajeDeError: (error: unknown) =>
    error instanceof Error ? error.message : 'Error inesperado',
}));

vi.mock('../services/authService', () => ({
  getSession: mocks.getSession,
  tienePermisoSesion: (_session: unknown, permission: string) =>
    mocks.permisos.includes(permission),
}));

vi.mock('../components/atoms/Aviso', () => ({
  default: ({ tipo, texto }: { tipo: string; texto: string }) => (
    <p role={tipo === 'error' ? 'alert' : 'status'}>{texto}</p>
  ),
}));

vi.mock('../components/molecules/PanelMensaje', () => ({
  default: ({
    tipo,
    titulo,
    detalle,
    accion,
  }: {
    tipo: string;
    titulo: string;
    detalle?: string;
    accion?: { texto: string; onClick: () => void };
  }) => (
    <section role={tipo === 'error' ? 'alert' : 'status'}>
      <p>{titulo}</p>
      {detalle && <p>{detalle}</p>}
      {accion && <button onClick={accion.onClick}>{accion.texto}</button>}
    </section>
  ),
}));

function tablaDeCitas({
  citas,
  nombreExportacion,
  renderAcciones,
}: {
  citas: CitaResumen[];
  nombreExportacion: string;
  renderAcciones?: (cita: CitaResumen) => ReactNode;
}) {
  return (
    <section aria-label="Resultados de citas">
      <p>{nombreExportacion}</p>
      {citas.map((cita) => (
        <div key={cita.id}>
          <span>{cita.codigo}</span>
          {renderAcciones?.(cita)}
        </div>
      ))}
    </section>
  );
}

vi.mock('../components/organisms/TablaCitasSheets', () => ({
  default: tablaDeCitas,
}));

vi.mock('../components/organisms/ListadoCitas', () => ({
  default: tablaDeCitas,
}));

vi.mock('../components/molecules/AccionesCita', () => ({
  default: ({
    cita,
    enCurso,
    onAccion,
  }: {
    cita: CitaResumen;
    enCurso?: string;
    onAccion: (cita: CitaResumen, estado: CitaResumen['estado']) => Promise<void>;
  }) => (
    <>
      <button
        type="button"
        disabled={Boolean(enCurso)}
        onClick={() => void onAccion(cita, 'COMPLETADA')}
      >
        Completar {cita.codigo}
      </button>
      <button
        type="button"
        disabled={Boolean(enCurso)}
        onClick={() => void onAccion(cita, 'CANCELADA')}
      >
        Cancelar {cita.codigo}
      </button>
    </>
  ),
}));

const cita: CitaResumen = {
  id: 'cita-101',
  codigo: 'CITA-101',
  fechaInicio: '2026-12-03T09:30:00-05:00',
  fechaFin: '2026-12-03T10:00:00-05:00',
  pacienteNombre: 'Ana Pérez',
  pacienteTelefono: '+593999123456',
  pacienteDocumento: '1712345678',
  estado: 'RESERVADA',
  servicio: { id: 'servicio-1', nombre: 'Valoración dental', tipo: 'VALORACION' },
  especialista: { id: 'especialista-1', nombreCompleto: 'Dra. Camila Morales' },
};
const citaAnterior: CitaResumen = {
  ...cita,
  id: 'cita-100',
  codigo: 'CITA-100',
  fechaInicio: '2026-12-03T08:30:00-05:00',
  fechaFin: '2026-12-03T09:00:00-05:00',
};

afterEach(cleanup);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.permisos = ['agenda:ver', 'agenda:gestionar'];
  mocks.getSession.mockReturnValue({ role: 'ADMIN', email: 'admin@citamed.test' });
  mocks.tienePermisoSesion.mockImplementation((_session, permission: string) =>
    mocks.permisos.includes(permission),
  );
  mocks.listarCitasPorFecha.mockResolvedValue([cita, citaAnterior]);
  mocks.listarCitasPorRango.mockResolvedValue([cita, citaAnterior]);
  mocks.cambiarEstadoCita.mockImplementation(async (id: string, request: { estado: string }) => ({
    ...cita,
    id,
    estado: request.estado,
  }));
});

describe('Agenda', () => {
  it('carga citas del día y permite actualizar el estado con permiso', async () => {
    const user = userEvent.setup();
    render(<Agenda />);

    expect(await screen.findByRole('region', { name: 'Resultados de citas' })).toBeInTheDocument();
    expect(mocks.listarCitasPorFecha).toHaveBeenCalledOnce();
    expect(screen.getByText('CITA-101')).toBeInTheDocument();
    const codigoAnterior = screen.getByText('CITA-100');
    const codigoActual = screen.getByText('CITA-101');
    expect(codigoAnterior.compareDocumentPosition(codigoActual) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Completar CITA-101' }));

    await waitFor(() =>
      expect(mocks.cambiarEstadoCita).toHaveBeenCalledWith('cita-101', {
        estado: 'COMPLETADA',
      }),
    );
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Cita CITA-101 de Ana Pérez marcada como completada.',
    );
  });

  it('cambia a semana, consulta un rango y cambia a vista de tarjetas', async () => {
    const user = userEvent.setup();
    render(<Agenda />);

    await screen.findByText('CITA-101');
    await user.click(screen.getByRole('tab', { name: 'Semana' }));
    await waitFor(() => expect(mocks.listarCitasPorRango).toHaveBeenCalledOnce());
    expect(screen.getByText(/Semana \d+ de \d{4}/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Tarjetas' }));
    expect(await screen.findByRole('region', { name: 'Resultados de citas' })).toBeInTheDocument();
    expect(mocks.cambiarEstadoCita).not.toHaveBeenCalled();
  });

  it('calcula los resúmenes de mes, año y rango y permite volver a la hoja', async () => {
    const user = userEvent.setup();
    render(<Agenda />);

    await screen.findByText('CITA-101');
    await user.click(screen.getByRole('tab', { name: 'Mes' }));
    expect(await screen.findByText(/(?:Enero|Febrero|Marzo|Abril|Mayo|Junio|Julio|Agosto|Septiembre|Octubre|Noviembre|Diciembre) de \d{4}/)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Año' }));
    expect(await screen.findByText(/Resumen anual \d{4}/)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Rango' }));
    expect(await screen.findByText(/Período del/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Hoja de cálculo' }));
    expect(screen.getByRole('region', { name: 'Resultados de citas' })).toBeInTheDocument();
    expect(mocks.listarCitasPorRango.mock.calls.length).toBeGreaterThanOrEqual(3);
  });

  it('muestra error de carga, permite reintentar y presenta el estado vacío', async () => {
    const user = userEvent.setup();
    mocks.listarCitasPorFecha
      .mockRejectedValueOnce(new Error('Servidor no disponible'))
      .mockResolvedValueOnce([]);
    render(<Agenda />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Servidor no disponible');
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('No hay citas registradas en este período')).toBeInTheDocument();
    expect(mocks.listarCitasPorFecha).toHaveBeenCalledTimes(2);
  });

  it('oculta las acciones a quien solo tiene permiso de lectura', async () => {
    mocks.permisos = ['agenda:ver'];
    render(<Agenda />);

    expect(await screen.findByText('CITA-101')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Completar CITA-101' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tarjetas' }));
    expect(screen.getByRole('region', { name: 'Resultados de citas' })).toBeInTheDocument();
  });

  it('muestra el error de una acción fallida y limpia el estado de procesamiento', async () => {
    const user = userEvent.setup();
    mocks.cambiarEstadoCita.mockRejectedValue(new Error('No se pudo actualizar la cita'));
    render(<Agenda />);

    await screen.findByText('CITA-101');
    await user.click(screen.getByRole('button', { name: 'Completar CITA-101' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo actualizar la cita');
    expect(screen.getByRole('button', { name: 'Completar CITA-101' })).toBeEnabled();
  });

  it('cancela una cita solo después de que el usuario confirma la acción', async () => {
    const user = userEvent.setup();
    const confirmacion = vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<Agenda />);

    await screen.findByText('CITA-101');
    await user.click(screen.getByRole('button', { name: 'Cancelar CITA-101' }));
    expect(confirmacion).toHaveBeenCalledWith(expect.stringContaining('Ana Pérez'));
    expect(mocks.cambiarEstadoCita).not.toHaveBeenCalled();

    confirmacion.mockReturnValue(true);
    await user.click(screen.getByRole('button', { name: 'Cancelar CITA-101' }));
    await waitFor(() =>
      expect(mocks.cambiarEstadoCita).toHaveBeenCalledWith('cita-101', { estado: 'CANCELADA' }),
    );
    expect(await screen.findByRole('status')).toHaveTextContent('marcada como cancelada');
  });
});
