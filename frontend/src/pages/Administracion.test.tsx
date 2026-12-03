import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Administracion from './Administracion';

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  listarEspecialistasAdmin: vi.fn(),
  listarPermisosCatalogo: vi.fn(),
  listarUsuariosAdmin: vi.fn(),
  listarServiciosAdmin: vi.fn(),
  actualizarHorarioEspecialistaAdmin: vi.fn(),
}));

vi.mock('../services/authService', () => ({
  getSession: mocks.getSession,
  permisosPorRol: () => ['horarios:gestionar'],
  tienePermisoSesion: (sesion: { permisos?: string[] } | null, permiso: string) =>
    Boolean(sesion?.permisos?.includes(permiso)),
}));

vi.mock('../services/adminService', () => ({
  CATALOGO_PERMISOS_LOCAL: [],
  listarEspecialistasAdmin: mocks.listarEspecialistasAdmin,
  listarPermisosCatalogo: mocks.listarPermisosCatalogo,
  listarUsuariosAdmin: mocks.listarUsuariosAdmin,
  listarServiciosAdmin: mocks.listarServiciosAdmin,
  actualizarHorarioEspecialistaAdmin: mocks.actualizarHorarioEspecialistaAdmin,
  actualizarEspecialistaAdmin: vi.fn(),
  actualizarServicioAdmin: vi.fn(),
  actualizarUsuarioAdmin: vi.fn(),
  crearEspecialistaAdmin: vi.fn(),
  crearServicioAdmin: vi.fn(),
  crearUsuarioAdmin: vi.fn(),
  desactivarEspecialistaAdmin: vi.fn(),
  desactivarServicioAdmin: vi.fn(),
  desactivarUsuarioAdmin: vi.fn(),
}));

const especialista = {
  id: 'especialista-1',
  registroProfesional: 'MSP-OD-10248',
  nombreCompleto: 'Dra. Camila Morales',
  especialidad: 'Odontología general',
  sillonOCabina: 'Sillón 1',
  horarioLaboral: { dias: [1, 2, 3, 4, 5], inicio: '08:30', fin: '17:30' },
  activo: true,
};

afterEach(cleanup);

describe('Administracion para recepción', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSession.mockReturnValue({
      token: 'token-de-prueba',
      role: 'RECEPCION',
      email: 'recepcion@example.test',
      permisos: ['horarios:gestionar'],
    });
    mocks.listarPermisosCatalogo.mockResolvedValue([]);
    mocks.listarEspecialistasAdmin.mockResolvedValue([especialista]);
    mocks.listarUsuariosAdmin.mockResolvedValue([]);
    mocks.listarServiciosAdmin.mockResolvedValue([]);
    mocks.actualizarHorarioEspecialistaAdmin.mockImplementation(
      async (_id: string, horarioLaboral: typeof especialista.horarioLaboral) => ({
        ...especialista,
        horarioLaboral,
      }),
    );
  });

  it('muestra edición de horarios sin permitir altas ni bajas de especialistas', async () => {
    render(<Administracion />);

    expect(await screen.findByRole('heading', { name: 'Horarios de especialistas' })).toBeInTheDocument();
    expect(await screen.findByText('Dra. Camila Morales')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Nuevo especialista' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Retirar' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Guardar horario' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Sáb' }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar horario' }));

    await waitFor(() =>
      expect(mocks.actualizarHorarioEspecialistaAdmin).toHaveBeenCalledWith(
        'especialista-1',
        { dias: [1, 2, 3, 4, 5, 6], inicio: '08:30', fin: '17:30' },
      ),
    );
  });
});
