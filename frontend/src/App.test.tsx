import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';

const SESSION_KEY = 'agenda_clinica_session';

function renderAt(path: string) {
  window.history.replaceState({}, '', path);
  return render(<App />);
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
});

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe('App routes', () => {
  it('redirige la raíz y el registro al inicio de sesión con registro bloqueado', () => {
    const { unmount } = renderAt('/');
    expect(screen.getByRole('heading', { name: 'Ingreso de personal' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Registrarse' })).toBeDisabled();

    unmount();
    renderAt('/registro');
    expect(screen.getByRole('heading', { name: 'Ingreso de personal' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Registrarse' })).toBeDisabled();
  });

  it('manda una ruta desconocida al enlace de inicio de sesión y muestra el pie global', () => {
    renderAt('/ruta-que-no-existe');

    expect(screen.getByRole('heading', { name: 'Página no encontrada' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Iniciar sesión' })).toHaveAttribute('href', '/login');
    expect(screen.getByText('By Citamed (release 0.3.1)')).toBeInTheDocument();
  });

  it('protege las páginas internas (/inicio y /recetas) cuando no existe una sesión válida', () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ role: 'ADMIN', token: '' }));
    const { unmount } = renderAt('/inicio');

    expect(screen.getByRole('heading', { name: 'Ingreso de personal' })).toBeInTheDocument();
    expect(screen.queryByText('Hola')).not.toBeInTheDocument();

    unmount();
    renderAt('/recetas');
    expect(screen.getByRole('heading', { name: 'Ingreso de personal' })).toBeInTheDocument();
  });

  it.each(['/inventario', '/recetas'])(
    'redirige desde %s a inicio si la sesión no tiene inventario:ver', async (path) => {
      localStorage.setItem(
        SESSION_KEY,
        JSON.stringify({
          token: 'token-valido',
          role: 'RECEPCION',
          email: 'recepcion@sonrisaintegral.ec',
          permisos: ['agenda:ver'],
        }),
      );

      renderAt(path);

      await waitFor(() => expect(window.location.pathname).toBe('/inicio'));
    },
  );
});
