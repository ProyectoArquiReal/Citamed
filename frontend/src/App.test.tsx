import { cleanup, render, screen } from '@testing-library/react';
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

  it('manda una ruta desconocida al enlace de inicio de sesión', () => {
    renderAt('/ruta-que-no-existe');

    expect(screen.getByRole('heading', { name: 'Página no encontrada' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Iniciar sesión' })).toHaveAttribute('href', '/login');
  });

  it('protege las páginas internas cuando no existe una sesión válida', () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ role: 'ADMIN', token: '' }));
    renderAt('/inicio');

    expect(screen.getByRole('heading', { name: 'Ingreso de personal' })).toBeInTheDocument();
    expect(screen.queryByText('Hola')).not.toBeInTheDocument();
  });
});
