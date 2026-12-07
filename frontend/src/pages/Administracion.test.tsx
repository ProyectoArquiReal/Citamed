import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Administracion from './Administracion';

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  listarEspecialistasAdmin: vi.fn(),
  listarPermisosCatalogo: vi.fn(),
  listarUsuariosAdmin: vi.fn(),
  listarServiciosAdmin: vi.fn(),
  actualizarHorarioEspecialistaAdmin: vi.fn(),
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
  actualizarEspecialistaAdmin: mocks.actualizarEspecialistaAdmin,
  actualizarServicioAdmin: mocks.actualizarServicioAdmin,
  actualizarUsuarioAdmin: mocks.actualizarUsuarioAdmin,
  crearEspecialistaAdmin: mocks.crearEspecialistaAdmin,
  crearServicioAdmin: mocks.crearServicioAdmin,
  crearUsuarioAdmin: mocks.crearUsuarioAdmin,
  desactivarEspecialistaAdmin: mocks.desactivarEspecialistaAdmin,
  desactivarServicioAdmin: mocks.desactivarServicioAdmin,
  desactivarUsuarioAdmin: mocks.desactivarUsuarioAdmin,
}));

vi.mock('../services/citasService', () => ({
  mensajeDeError: (error: unknown) => error instanceof Error ? error.message : 'Error de prueba',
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

  it('permite a administración abrir los paneles de usuarios y servicios', async () => {
    const permisos = [
      { clave: 'inventario:ver', modulo: 'Inventario', etiqueta: 'Consultar inventario', descripcion: 'Visualizar productos.' },
      { clave: 'agenda:gestionar', modulo: 'Agenda', etiqueta: 'Gestionar citas', descripcion: 'Actualizar estados.' },
    ];
    mocks.getSession.mockReturnValue({
      token: 'token-admin', role: 'ADMIN', email: 'admin@example.test',
      permisos: ['especialistas:gestionar', 'horarios:gestionar', 'usuarios:gestionar', 'servicios:gestionar'],
    });
    mocks.listarPermisosCatalogo.mockResolvedValue(permisos);
    const usuario = {
      id: 'usuario-1', email: 'valeria@example.test', nombreCompleto: 'Valeria Cevallos',
      rol: 'RECEPCION', permisos: ['agenda:ver'], activo: true, ultimoAcceso: null, createdAt: '2026-12-01',
    };
    mocks.listarUsuariosAdmin.mockResolvedValue([usuario]);
    mocks.actualizarUsuarioAdmin.mockImplementation(async (_id, payload) => ({
      ...usuario,
      ...payload,
      permisos: payload.permisos ?? usuario.permisos,
      activo: payload.activo ?? usuario.activo,
    }));
    mocks.listarServiciosAdmin.mockResolvedValue([{
      id: 'servicio-1', codigo: 'VAL-01', nombre: 'Valoración', descripcion: null,
      tipo: 'VALORACION', duracionMinutos: 30, precioBase: 25, requiereInsumos: false, activo: true,
    }]);
    render(<Administracion />);

    expect(await screen.findByRole('heading', { name: 'Administración de la clínica' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Usuarios y permisos' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Servicios clínicos' })).toBeInTheDocument();
    expect(screen.getByLabelText('Nombre completo *')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Usuarios y permisos' }));
    expect(await screen.findByText('Valeria Cevallos')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Permisos de Valeria Cevallos' }));
    expect(screen.getByRole('checkbox', { name: /Consultar inventario/ })).not.toBeChecked();
    fireEvent.click(screen.getByRole('checkbox', { name: /Consultar inventario/ }));
    await waitFor(() => expect(mocks.actualizarUsuarioAdmin).toHaveBeenCalledWith('usuario-1', {
      permisos: ['agenda:ver', 'inventario:ver'],
    }));
    fireEvent.change(screen.getByLabelText('Rol de Valeria Cevallos'), { target: { value: 'ADMIN_BODEGA' } });
    await waitFor(() => expect(mocks.actualizarUsuarioAdmin).toHaveBeenCalledWith('usuario-1', {
      rol: 'ADMIN_BODEGA', permisos: ['horarios:gestionar'],
    }));
    fireEvent.click(screen.getByRole('button', { name: 'Desactivar' }));
    await waitFor(() => expect(mocks.desactivarUsuarioAdmin).toHaveBeenCalledWith('usuario-1'));

    fireEvent.click(screen.getByRole('tab', { name: 'Servicios clínicos' }));
    expect(await screen.findAllByText('Valoración')).toHaveLength(3);
    expect(screen.getByText('$25.00')).toBeInTheDocument();
    expect(screen.getByText('$25.00').parentElement).toHaveTextContent('30 min');
  });

  it('crea personal con rol y permisos definidos por la sesión administradora', async () => {
    const personalNuevo = {
      id: 'usuario-2', email: 'andrea@example.test', nombreCompleto: 'Andrea Cedeño',
      rol: 'RECEPCION', permisos: ['horarios:gestionar'], activo: true,
      ultimoAcceso: null, createdAt: '2026-12-03',
    };
    mocks.getSession.mockReturnValue({
      token: 'token-admin', role: 'ADMIN', email: 'admin@example.test', permisos: ['usuarios:gestionar'],
    });
    mocks.crearUsuarioAdmin.mockResolvedValue(personalNuevo);
    render(<Administracion />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Usuarios y permisos' }));
    fireEvent.click(screen.getByRole('button', { name: 'Nuevo usuario' }));
    fireEvent.change(screen.getByLabelText('Nombre completo *'), { target: { value: 'Andrea Cedeño' } });
    fireEvent.change(screen.getByLabelText('Correo electrónico *'), { target: { value: 'andrea@example.test' } });
    fireEvent.change(screen.getByLabelText('Contraseña temporal *'), { target: { value: 'clave-segura' } });
    fireEvent.change(screen.getByLabelText('Rol base'), { target: { value: 'RECEPCION' } });
    fireEvent.click(screen.getByRole('button', { name: 'Crear usuario' }));

    await waitFor(() => expect(mocks.crearUsuarioAdmin).toHaveBeenCalledWith({
      nombreCompleto: 'Andrea Cedeño', email: 'andrea@example.test', password: 'clave-segura',
      rol: 'RECEPCION', permisos: ['horarios:gestionar'],
    }));
    expect(await screen.findByText('Usuario Andrea Cedeño creado.')).toBeInTheDocument();
  });

  it('edita usuario existente enviando nueva contraseña solo si no está vacía', async () => {
    const usuario = {
      id: 'usuario-1',
      email: 'valeria@example.test',
      nombreCompleto: 'Valeria Cevallos',
      rol: 'RECEPCION',
      permisos: ['agenda:ver'],
      activo: true,
      ultimoAcceso: null,
      createdAt: '2026-12-01',
    };
    mocks.getSession.mockReturnValue({
      token: 'token-admin',
      role: 'ADMIN',
      email: 'admin@example.test',
      permisos: ['usuarios:gestionar'],
    });
    mocks.listarUsuariosAdmin.mockResolvedValue([usuario]);
    mocks.actualizarUsuarioAdmin.mockImplementation(async (_id, payload) => ({
      ...usuario,
      nombreCompleto: payload.nombreCompleto ?? usuario.nombreCompleto,
    }));
    render(<Administracion />);

    await screen.findByText('Valeria Cevallos');
    fireEvent.click(screen.getByRole('button', { name: 'Editar Valeria Cevallos' }));
    const inputNombre = screen.getByDisplayValue('Valeria Cevallos');
    const inputPassword = screen.getByLabelText('Nueva contraseña (opcional, mín. 8 caracteres)');

    fireEvent.change(inputNombre, { target: { value: 'Valeria Cevallos M.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() =>
      expect(mocks.actualizarUsuarioAdmin).toHaveBeenCalledWith('usuario-1', {
        nombreCompleto: 'Valeria Cevallos M.',
      }),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Editar Valeria Cevallos M.' }));
    fireEvent.change(screen.getByLabelText('Nueva contraseña (opcional, mín. 8 caracteres)'), {
      target: { value: 'nuevaClave123' },
    });
    expect(inputPassword).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() =>
      expect(mocks.actualizarUsuarioAdmin).toHaveBeenCalledWith('usuario-1', {
        nombreCompleto: 'Valeria Cevallos M.',
        password: 'nuevaClave123',
      }),
    );
  });

  it('crea procedimientos y reactiva servicios clínicos desactivados', async () => {
    const user = {
      id: 'servicio-nuevo', codigo: 'PRO-003', nombre: 'Profilaxis nueva', descripcion: 'Limpieza',
      tipo: 'PROCEDIMIENTO', duracionMinutos: 45, precioBase: 35, requiereInsumos: true, activo: true,
    };
    const servicioExistente = {
      id: 'servicio-1', codigo: 'VAL-01', nombre: 'Valoración', descripcion: null,
      tipo: 'VALORACION', duracionMinutos: 30, precioBase: 25, requiereInsumos: false, activo: false,
    };
    mocks.getSession.mockReturnValue({
      token: 'token-admin', role: 'ADMIN', email: 'admin@example.test', permisos: ['servicios:gestionar'],
    });
    mocks.listarServiciosAdmin.mockResolvedValue([servicioExistente]);
    mocks.crearServicioAdmin.mockResolvedValue(user);
    mocks.actualizarServicioAdmin.mockResolvedValue({ ...servicioExistente, activo: true });
    render(<Administracion />);
    fireEvent.change(await screen.findByLabelText('Código *'), { target: { value: 'PRO-003' } });
    fireEvent.change(screen.getByLabelText('Nombre *'), { target: { value: 'Profilaxis nueva' } });
    fireEvent.change(screen.getByLabelText('Tipo *'), { target: { value: 'PROCEDIMIENTO' } });
    fireEvent.change(screen.getByLabelText('Duración (min) *'), { target: { value: '45' } });
    fireEvent.change(screen.getByLabelText('Precio base ($) *'), { target: { value: '35' } });
    fireEvent.change(screen.getByLabelText('Descripción'), { target: { value: 'Limpieza' } });
    fireEvent.click(screen.getByRole('button', { name: 'Añadir servicio' }));

    await waitFor(() => expect(mocks.crearServicioAdmin).toHaveBeenCalledWith({
      codigo: 'PRO-003', nombre: 'Profilaxis nueva', tipo: 'PROCEDIMIENTO',
      duracionMinutos: 45, precioBase: 35, descripcion: 'Limpieza', requiereInsumos: true,
    }));
    expect(await screen.findByText('Servicio Profilaxis nueva añadido al catálogo.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reactivar' }));
    await waitFor(() => expect(mocks.actualizarServicioAdmin).toHaveBeenCalledWith('servicio-1', { activo: true }));
  });

  it('valida jornada del especialista y permite crearlo, retirarlo y reactivarlo', async () => {
    const nuevo = {
      ...especialista,
      id: 'especialista-nuevo',
      nombreCompleto: 'Dra. Laura Mena',
      horarioLaboral: { dias: [6], inicio: '08:30', fin: '17:30' },
    };
    mocks.getSession.mockReturnValue({
      token: 'token-admin', role: 'ADMIN', email: 'admin@example.test',
      permisos: ['especialistas:gestionar', 'horarios:gestionar'],
    });
    mocks.crearEspecialistaAdmin.mockResolvedValue(nuevo);
    mocks.desactivarEspecialistaAdmin.mockResolvedValue({ id: especialista.id });
    mocks.actualizarEspecialistaAdmin.mockResolvedValue({ ...especialista, activo: true });
    render(<Administracion />);

    const formTitle = await screen.findByRole('heading', { name: 'Nuevo especialista' });
    const formulario = within(formTitle.closest('form') as HTMLFormElement);
    fireEvent.change(formulario.getByLabelText('Nombre completo *'), { target: { value: 'Dra. Laura Mena' } });
    fireEvent.change(formulario.getByLabelText('Registro profesional *'), { target: { value: 'MSP-OD-10999' } });
    fireEvent.change(formulario.getByLabelText('Especialidad *'), { target: { value: 'Ortodoncia' } });
    for (const dia of ['Lun', 'Mar', 'Mié', 'Jue', 'Vie']) {
      fireEvent.click(formulario.getByRole('button', { name: dia }));
    }
    fireEvent.click(formulario.getByRole('button', { name: 'Añadir especialista' }));
    expect(await screen.findByText('Selecciona al menos un día laboral.')).toBeInTheDocument();
    expect(mocks.crearEspecialistaAdmin).not.toHaveBeenCalled();

    fireEvent.click(formulario.getByRole('button', { name: 'Sáb' }));
    fireEvent.click(formulario.getByRole('button', { name: 'Añadir especialista' }));
    await waitFor(() => expect(mocks.crearEspecialistaAdmin).toHaveBeenCalledWith({
      nombreCompleto: 'Dra. Laura Mena',
      registroProfesional: 'MSP-OD-10999',
      especialidad: 'Ortodoncia',
      sillonOCabina: undefined,
      horarioLaboral: { dias: [6], inicio: '08:30', fin: '17:30' },
    }));
    expect(await screen.findByText('Especialista Dra. Laura Mena registrado.')).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: 'Retirar' })[1]);
    await waitFor(() => expect(mocks.desactivarEspecialistaAdmin).toHaveBeenCalledWith('especialista-1'));
    fireEvent.click(await screen.findByRole('button', { name: 'Reactivar' }));
    await waitFor(() => expect(mocks.actualizarEspecialistaAdmin).toHaveBeenCalledWith(
      'especialista-1',
      { activo: true },
    ));
  });
});
