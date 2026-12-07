import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import Inicio from './Inicio';

const mocks = vi.hoisted(() => ({
  session: null as { role: string; email: string; nombre?: string } | null,
  permissions: [] as string[],
}));

vi.mock('../services/authService', () => ({
  getSession: () => mocks.session,
  tienePermisoSesion: (_session: unknown, permission: string) =>
    mocks.permissions.includes(permission),
}));

function renderInicio() {
  return render(
    <MemoryRouter>
      <Inicio />
    </MemoryRouter>,
  );
}

afterEach(cleanup);

beforeEach(() => {
  mocks.session = { role: 'OWNER', email: 'admin@citamed.test', nombre: 'Ana' };
  mocks.permissions = [
    'citas:agendar',
    'agenda:ver',
    'inventario:ver',
    'horarios:gestionar',
    'especialistas:gestionar',
    'usuarios:gestionar',
    'servicios:gestionar',
  ];
});

describe('Inicio', () => {
  it('presenta accesos operativos según permisos de administrador', () => {
    renderInicio();

    expect(screen.getByRole('heading', { name: 'Hola, Ana' })).toBeInTheDocument();
    expect(screen.getByText(/Clínica Dental Sonrisa Integral/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Agendar con calendario clínico/ })).toHaveAttribute(
      'href',
      '/agendar',
    );
    expect(screen.getByRole('link', { name: /Agenda por día, semana, mes y año/ })).toHaveAttribute(
      'href',
      '/agenda',
    );
    expect(screen.getByRole('link', { name: /Administración de la clínica/ })).toHaveAttribute(
      'href',
      '/administracion',
    );
  });

  it('adapta el acceso administrativo a un usuario que solo gestiona horarios', () => {
    mocks.session = { role: 'RECEPCION', email: 'recepcion@citamed.test' };
    mocks.permissions = ['agenda:ver', 'horarios:gestionar'];
    renderInicio();

    const acceso = screen.getByRole('link', { name: /Horarios de especialistas/ });
    expect(acceso).toHaveAttribute('href', '/administracion');
    expect(within(acceso).getByText(/Consulta la jornada semanal/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Agendar con calendario clínico/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Inventario, productos y recetas/ })).not.toBeInTheDocument();
  });

  it('no muestra accesos sin permisos y admite sesión sin nombre', () => {
    mocks.session = { role: 'ESPECIALISTA', email: 'especialista@citamed.test' };
    mocks.permissions = [];
    renderInicio();

    expect(screen.getByRole('heading', { name: 'Hola' })).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
