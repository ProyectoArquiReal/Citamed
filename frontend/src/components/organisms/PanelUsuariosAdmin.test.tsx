import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PanelUsuariosAdmin from './PanelUsuariosAdmin';
import type { DefinicionPermiso, UsuarioAdministrable } from '../../types/admin';
import type { UserRole } from '../../types/auth';

const ROLES_OPCIONES: { valor: UserRole; etiqueta: string }[] = [
  { valor: 'OWNER', etiqueta: 'Propietario' },
  { valor: 'ADMIN', etiqueta: 'Administrador' },
  { valor: 'RECEPCION', etiqueta: 'Recepción' },
  { valor: 'ADMIN_BODEGA', etiqueta: 'Admin Bodega' },
  { valor: 'ESPECIALISTA', etiqueta: 'Especialista' },
];

const PERMISOS: DefinicionPermiso[] = [
  {
    clave: 'agenda:ver',
    modulo: 'Agenda',
    etiqueta: 'Ver agenda',
    descripcion: 'Consultar citas.',
  },
  {
    clave: 'inventario:ver',
    modulo: 'Inventario',
    etiqueta: 'Consultar inventario',
    descripcion: 'Visualizar insumos.',
  },
];

function crearUsuarios(cantidad: number): UsuarioAdministrable[] {
  return Array.from({ length: cantidad }, (_, i) => {
    const num = String(i + 1).padStart(2, '0');
    return {
      id: `usr-${num}`,
      email: `alumno${num}@sonrisaintegral.ec`,
      nombreCompleto: `Alumno ${num}`,
      rol: i % 3 === 0 ? 'ADMIN_BODEGA' : 'RECEPCION',
      permisos: ['agenda:ver'],
      activo: i !== 2,
      ultimoAcceso: null,
      createdAt: '2026-12-01',
    };
  });
}

afterEach(cleanup);

describe('PanelUsuariosAdmin', () => {
  it('busca por nombre/correo, filtra por rol e inactivos y limpia filtros', () => {
    const usuarios = crearUsuarios(6);
    render(
      <PanelUsuariosAdmin
        usuarios={usuarios}
        catalogoPermisos={PERMISOS}
        rolesOpciones={ROLES_OPCIONES}
        onCrearUsuario={vi.fn()}
        onCambiarRol={vi.fn()}
        onAlternarActivo={vi.fn()}
        onAlternarPermiso={vi.fn()}
        onGuardarEdicion={vi.fn()}
      />,
    );

    const buscador = screen.getByLabelText('Buscar usuario');
    fireEvent.change(buscador, { target: { value: 'alumno05@' } });
    expect(screen.getByText('Alumno 05')).toBeInTheDocument();
    expect(screen.queryByText('Alumno 01')).not.toBeInTheDocument();

    fireEvent.change(buscador, { target: { value: 'inexistente' } });
    expect(screen.getByText('No hay usuarios que coincidan con el filtro actual.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    expect(screen.getByText('Alumno 01')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Inactivos (1)' }));
    expect(screen.getByText('Alumno 03')).toBeInTheDocument();
    expect(screen.queryByText('Alumno 01')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Admin Bodega (2)' }));
    expect(screen.getByText('Alumno 01')).toBeInTheDocument();
    expect(screen.getByText('Alumno 04')).toBeInTheDocument();
    expect(screen.queryByText('Alumno 02')).not.toBeInTheDocument();
  });

  it('expande los permisos de un solo usuario a la vez y permite abrir/cerrar el modal de alta', async () => {
    const usuarios = crearUsuarios(3);
    const onCrearUsuario = vi.fn().mockResolvedValue(undefined);
    render(
      <PanelUsuariosAdmin
        usuarios={usuarios}
        catalogoPermisos={PERMISOS}
        rolesOpciones={ROLES_OPCIONES}
        onCrearUsuario={onCrearUsuario}
        onCambiarRol={vi.fn()}
        onAlternarActivo={vi.fn()}
        onAlternarPermiso={vi.fn()}
        onGuardarEdicion={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Permisos de Alumno 01' }));
    expect(screen.getByRole('checkbox', { name: /Consultar inventario/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Permisos de Alumno 02' }));
    expect(screen.getAllByRole('checkbox', { name: /Consultar inventario/ })).toHaveLength(1);
    expect(
      screen.getByRole('button', { name: 'Permisos de Alumno 01' }),
    ).toHaveAttribute('aria-expanded', 'false');
    expect(
      screen.getByRole('button', { name: 'Permisos de Alumno 02' }),
    ).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Nuevo usuario' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Nombre completo *'), {
      target: { value: 'Nuevo Alumno' },
    });
    fireEvent.change(screen.getByLabelText('Correo electrónico *'), {
      target: { value: 'nuevo@sonrisaintegral.ec' },
    });
    fireEvent.change(screen.getByLabelText('Contraseña temporal *'), {
      target: { value: 'ClaveDemo2026!' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Crear usuario' }));

    await waitFor(() =>
      expect(onCrearUsuario).toHaveBeenCalledWith({
        nombreCompleto: 'Nuevo Alumno',
        email: 'nuevo@sonrisaintegral.ec',
        password: 'ClaveDemo2026!',
        rol: 'RECEPCION',
      }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('pagina en bloques de 10 usuarios cuando hay más de 10 registros', () => {
    const usuarios = crearUsuarios(25);
    render(
      <PanelUsuariosAdmin
        usuarios={usuarios}
        catalogoPermisos={PERMISOS}
        rolesOpciones={ROLES_OPCIONES}
        onCrearUsuario={vi.fn()}
        onCambiarRol={vi.fn()}
        onAlternarActivo={vi.fn()}
        onAlternarPermiso={vi.fn()}
        onGuardarEdicion={vi.fn()}
      />,
    );

    expect(screen.getByText('Mostrando 1–10 de 25')).toBeInTheDocument();
    expect(screen.getByText('Página 1 de 3')).toBeInTheDocument();
    expect(screen.getByText('Alumno 01')).toBeInTheDocument();
    expect(screen.queryByText('Alumno 11')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Siguiente/ }));
    expect(screen.getByText('Mostrando 11–20 de 25')).toBeInTheDocument();
    expect(screen.getByText('Alumno 11')).toBeInTheDocument();
    expect(screen.queryByText('Alumno 01')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Siguiente/ }));
    expect(screen.getByText('Mostrando 21–25 de 25')).toBeInTheDocument();
    expect(screen.getByText('Alumno 25')).toBeInTheDocument();
  });
});
