import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LoginPage } from './LoginPage';

const mocks = vi.hoisted(() => ({
  login: vi.fn(),
  loginDemo: vi.fn(),
  register: vi.fn(),
  navigate: vi.fn(),
  mensajeDeError: vi.fn(),
}));

vi.mock('react-router-dom', () => ({ useNavigate: () => mocks.navigate }));
vi.mock('../services/authService', () => ({
  login: mocks.login,
  loginDemo: mocks.loginDemo,
  register: mocks.register,
}));
vi.mock('../services/citasService', () => ({
  USANDO_MOCKS: true,
  mensajeDeError: mocks.mensajeDeError,
}));

afterEach(cleanup);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.login.mockResolvedValue({ role: 'RECEPCION' });
  mocks.loginDemo.mockImplementation((_email: string, role: string) => ({ role }));
  mocks.mensajeDeError.mockReturnValue('No se pudo crear la cuenta.');
});

describe('LoginPage', () => {
  it('mantiene el acceso a registro deshabilitado incluso si la ruta solicita ese modo', () => {
    render(<LoginPage modoInicial="registro" />);

    expect(screen.getByRole('heading', { name: '¡BIENVENIDO A CLÍNICA SONRISA!' })).toBeInTheDocument();
    expect(screen.getByText('Citamed')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Ingreso de personal' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Registrarse' })).toBeDisabled();
    expect(screen.queryByLabelText('Nombre completo')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Perfil inicial')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Crear cuenta y entrar' })).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Logo de Citamed' })).toHaveAttribute(
      'src',
      '/logo-citamed-positivo.png',
    );
    expect(screen.getByText('By Citamed (release 0.3.2)')).toBeInTheDocument();
    expect(mocks.register).not.toHaveBeenCalled();
  });

  it.each([
    ['OWNER', '/inicio'],
    ['ADMIN', '/inicio'],
    ['ADMIN_BODEGA', '/inventario'],
    ['RECEPCION', '/agenda'],
    ['ESPECIALISTA', '/agenda'],
  ])('inicia sesión con rol %s y redirige a %s', async (role, destino) => {
    const user = userEvent.setup();
    mocks.login.mockResolvedValue({ role });
    render(<LoginPage />);

    await user.type(screen.getByLabelText('Correo electrónico'), 'persona@citamed.test');
    await user.type(screen.getByLabelText('Contraseña'), 'clave-segura');
    await user.click(screen.getByRole('button', { name: 'Iniciar sesión' }));

    await waitFor(() => expect(mocks.login).toHaveBeenCalledWith({
      email: 'persona@citamed.test',
      password: 'clave-segura',
    }));
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith(destino));
  });

  it('muestra un mensaje seguro si falla el inicio de sesión y restablece el botón', async () => {
    const user = userEvent.setup();
    mocks.login.mockRejectedValue(new Error('detalle interno'));
    render(<LoginPage />);

    await user.type(screen.getByLabelText('Correo electrónico'), 'invalido@citamed.test');
    await user.type(screen.getByLabelText('Contraseña'), 'incorrecta');
    await user.click(screen.getByRole('button', { name: 'Iniciar sesión' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudo iniciar sesión. Verifica tus credenciales o la conexión con el servidor.',
    );
    expect(screen.getByRole('button', { name: 'Iniciar sesión' })).toBeEnabled();
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it('limpia el error al volver a seleccionar el tab de inicio de sesión', async () => {
    const user = userEvent.setup();
    mocks.login.mockRejectedValue(new Error('credenciales inválidas'));
    render(<LoginPage />);

    await user.type(screen.getByLabelText('Correo electrónico'), 'persona@citamed.test');
    await user.type(screen.getByLabelText('Contraseña'), 'incorrecta');
    await user.click(screen.getByRole('button', { name: 'Iniciar sesión' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Iniciar sesión' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('deshabilita el envío durante la petición y vuelve a navegación al completarla', async () => {
    const user = userEvent.setup();
    let resolver: ((sesion: { role: string }) => void) | undefined;
    mocks.login.mockReturnValue(new Promise((resolve) => { resolver = resolve; }));
    render(<LoginPage />);

    await user.type(screen.getByLabelText('Correo electrónico'), 'persona@citamed.test');
    await user.type(screen.getByLabelText('Contraseña'), 'clave-segura');
    await user.click(screen.getByRole('button', { name: 'Iniciar sesión' }));
    expect(screen.getByRole('button', { name: 'Ingresando...' })).toBeDisabled();

    resolver?.({ role: 'RECEPCION' });
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith('/agenda'));
    expect(screen.getByRole('button', { name: 'Iniciar sesión' })).toBeEnabled();
  });

  it('permite los accesos de demostración y navega según cada rol', () => {
    render(<LoginPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Propietario' }));
    expect(mocks.loginDemo).toHaveBeenLastCalledWith('admin@sonrisaintegral.ec', 'OWNER');
    expect(mocks.navigate).toHaveBeenLastCalledWith('/inicio');

    fireEvent.click(screen.getByRole('button', { name: 'Recepción' }));
    expect(mocks.loginDemo).toHaveBeenLastCalledWith('recepcion@sonrisaintegral.ec', 'RECEPCION');
    expect(mocks.navigate).toHaveBeenLastCalledWith('/agenda');

    fireEvent.click(screen.getByRole('button', { name: 'Bodega' }));
    expect(mocks.loginDemo).toHaveBeenLastCalledWith('bodega@sonrisaintegral.ec', 'ADMIN_BODEGA');
    expect(mocks.navigate).toHaveBeenLastCalledWith('/inventario');
  });
});
