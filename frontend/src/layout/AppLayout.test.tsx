import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import AppLayout from './AppLayout';

const mocks = vi.hoisted(() => ({
  session: null as { role: string; email: string; nombre?: string } | null,
  permissions: [] as string[],
  logout: vi.fn(),
}));

vi.mock('../services/authService', () => ({
  getSession: () => mocks.session,
  logout: mocks.logout,
  tienePermisoSesion: (session: { role?: string } | null, permission: string) =>
    session?.role === 'ADMIN' || session?.role === 'OWNER' || mocks.permissions.includes(permission),
}));

vi.mock('../constants/funciones', () => ({
  INVENTARIO_HABILITADO: true,
}));

function CurrentPath() {
  const location = useLocation();
  return <output aria-label="Ruta actual">{location.pathname}</output>;
}

function renderLayout() {
  return render(
    <MemoryRouter initialEntries={['/inicio']}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/inicio" element={<p>Contenido de inicio</p>} />
          <Route path="/agenda" element={<p>Contenido de agenda</p>} />
        </Route>
      </Routes>
      <CurrentPath />
    </MemoryRouter>,
  );
}

afterEach(cleanup);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.session = {
    role: 'OWNER',
    email: 'admin@citamed.test',
    nombre: 'Ana administradora',
  };
  mocks.permissions = [
    'citas:agendar',
    'agenda:ver',
    'agenda:gestionar',
    'inventario:ver',
    'horarios:gestionar',
    'especialistas:gestionar',
    'usuarios:gestionar',
    'servicios:gestionar',
  ];
});

describe('AppLayout', () => {
  it('muestra navegación, identidad, sesión y la ruta interna', () => {
    renderLayout();

    const nav = within(screen.getByRole('navigation', { name: 'Navegación principal' }));
    expect(nav.getByRole('link', { name: 'Inicio' })).toHaveAttribute('aria-current', 'page');
    expect(nav.getByRole('link', { name: 'Agendar cita' })).toHaveAttribute('href', '/agendar');
    expect(nav.getByRole('link', { name: 'Agenda' })).toHaveAttribute('href', '/agenda');
    expect(nav.getByRole('link', { name: 'Inventario' })).toHaveAttribute('href', '/inventario');
    expect(nav.getByRole('link', { name: 'Recetas' })).toHaveAttribute('href', '/recetas');
    expect(nav.getByRole('link', { name: 'Administración' })).toHaveAttribute(
      'href',
      '/administracion',
    );
    expect(screen.getByText('Ana administradora')).toBeInTheDocument();
    expect(screen.getByText('Propietario')).toBeInTheDocument();
    expect(screen.getByText('By Citamed (release 0.3.1)')).toBeInTheDocument();
    expect(screen.getByText('Contenido de inicio')).toBeInTheDocument();
  });

  it('filtra opciones por permisos y da acceso solo a edición de horarios', () => {
    mocks.session = { role: 'RECEPCION', email: 'recepcion@citamed.test' };
    mocks.permissions = ['agenda:ver', 'horarios:gestionar'];
    renderLayout();

    const nav = within(screen.getByRole('navigation', { name: 'Navegación principal' }));
    expect(nav.getByRole('link', { name: 'Horarios' })).toHaveAttribute(
      'href',
      '/administracion',
    );
    expect(nav.queryByRole('link', { name: 'Administración' })).not.toBeInTheDocument();
    expect(nav.queryByRole('link', { name: 'Agendar cita' })).not.toBeInTheDocument();
    expect(nav.queryByRole('link', { name: 'Inventario' })).not.toBeInTheDocument();
    expect(nav.queryByRole('link', { name: 'Recetas' })).not.toBeInTheDocument();
  });

  it.each([
    ['RECEPCIONISTA', ['agenda:ver', 'inventario:ver']],
    ['ADMIN_BODEGA', ['agenda:ver', 'inventario:ver', 'inventario:gestionar']],
    ['ADMIN', []],
  ])('muestra Inventario y Recetas a %s con acceso autorizado', (role, permissions) => {
    mocks.session = { role, email: `${role.toLowerCase()}@citamed.test` };
    mocks.permissions = permissions;
    renderLayout();

    const nav = within(screen.getByRole('navigation', { name: 'Navegación principal' }));
    expect(nav.getByRole('link', { name: 'Inventario' })).toHaveAttribute('href', '/inventario');
    expect(nav.getByRole('link', { name: 'Recetas' })).toHaveAttribute('href', '/recetas');
  });

  it('abre el menú móvil, cierra al navegar y cierra la sesión', () => {
    renderLayout();

    fireEvent.click(screen.getByRole('button', { name: 'Abrir menú' }));
    const mobileNav = screen.getAllByRole('navigation').find((nav) =>
      within(nav).queryByRole('link', { name: 'Agenda' }),
    );
    expect(mobileNav).toBeDefined();
    fireEvent.click(within(mobileNav!).getByRole('link', { name: 'Agenda' }));
    expect(screen.getByLabelText('Ruta actual')).toHaveTextContent('/agenda');

    fireEvent.click(screen.getByRole('button', { name: 'Abrir menú' }));
    fireEvent.click(screen.getByRole('button', { name: 'Salir' }));
    expect(mocks.logout).toHaveBeenCalledOnce();
    expect(screen.getByLabelText('Ruta actual')).toHaveTextContent('/login');
  });
});
