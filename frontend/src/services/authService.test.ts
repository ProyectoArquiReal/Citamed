import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';
import {
  getSession,
  login,
  loginDemo,
  logout,
  permisosPorRol,
  register,
  tienePermisoSesion,
} from './authService';
import type { LoginResponse, UserRole } from '../types/auth';

function respuesta(rol: string, permisos?: LoginResponse['user']['permisos']): LoginResponse {
  return {
    accessToken: 'token-servidor',
    tokenType: 'Bearer',
    expiresIn: 3600,
    user: {
      id: 'usuario-1',
      consultorioId: 'consultorio-1',
      email: 'persona@citamed.test',
      nombreCompleto: 'Persona de prueba',
      rol,
      permisos,
    },
  };
}

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('authService', () => {
  it.each([
    ['OWNER', 'OWNER'],
    ['ADMIN', 'ADMIN'],
    ['ADMIN_BODEGA', 'ADMIN_BODEGA'],
    ['ESPECIALISTA', 'ESPECIALISTA'],
    ['RECEPCION', 'RECEPCION'],
    ['RECEPCIONISTA', 'RECEPCION'],
    ['ROL_HEREDADO', 'RECEPCION'],
  ])('normaliza el rol %s al autenticar', async (rolApi, rolEsperado) => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: respuesta(rolApi) } as never);

    const sesion = await login({ email: 'persona@citamed.test', password: 'clave' });

    expect(post).toHaveBeenCalledWith('/auth/login', {
      email: 'persona@citamed.test',
      password: 'clave',
    });
    expect(sesion).toMatchObject({
      token: 'token-servidor',
      role: rolEsperado,
      email: 'persona@citamed.test',
      nombre: 'Persona de prueba',
    });
    expect(getSession()).toEqual(sesion);
    expect(sesion.permisos).toEqual(permisosPorRol(rolEsperado as UserRole));
  });

  it('conserva permisos explícitos del servidor y los guarda al registrar', async () => {
    const permisos = ['agenda:ver'] as const;
    const post = vi.spyOn(api, 'post').mockResolvedValue({
      data: respuesta('ADMIN_BODEGA', [...permisos]),
    } as never);

    const sesion = await register({
      nombreCompleto: 'Persona nueva',
      email: 'nueva@citamed.test',
      password: 'clave-segura',
      rol: 'ADMIN_BODEGA',
    });

    expect(post).toHaveBeenCalledWith('/auth/register', {
      nombreCompleto: 'Persona nueva',
      email: 'nueva@citamed.test',
      password: 'clave-segura',
      rol: 'ADMIN_BODEGA',
    });
    expect(sesion.permisos).toEqual(['agenda:ver']);
    expect(getSession()).toEqual(sesion);
  });

  it('asigna los permisos predeterminados correctos por rol', () => {
    expect(permisosPorRol('OWNER')).toContain('usuarios:gestionar');
    expect(permisosPorRol('ADMIN')).toContain('especialistas:gestionar');
    expect(permisosPorRol('ADMIN_BODEGA')).toEqual([
      'agenda:ver',
      'inventario:ver',
      'inventario:gestionar',
      'servicios:gestionar',
    ]);
    expect(permisosPorRol('ESPECIALISTA')).toEqual(['agenda:ver', 'agenda:gestionar']);
    expect(permisosPorRol('RECEPCION')).toContain('horarios:gestionar');
    expect(permisosPorRol('RECEPCION')).not.toContain('usuarios:gestionar');
  });

  it('evalúa permisos de sesión para administración, permisos explícitos y roles base', () => {
    expect(tienePermisoSesion(null, 'agenda:ver')).toBe(false);
    expect(
      tienePermisoSesion({ token: 'token', role: 'OWNER', email: 'o@test' }, 'usuarios:gestionar'),
    ).toBe(true);
    expect(
      tienePermisoSesion(
        { token: 'token', role: 'RECEPCION', email: 'r@test', permisos: ['agenda:ver'] },
        'horarios:gestionar',
      ),
    ).toBe(false);
    expect(
      tienePermisoSesion({ token: 'token', role: 'RECEPCION', email: 'r@test' }, 'horarios:gestionar'),
    ).toBe(true);
  });

  it.each([
    ['OWNER', 'Dirección Clínica (Demo)'],
    ['ADMIN', 'Administrador Clínica (Demo)'],
    ['RECEPCION', 'Valeria Cevallos (Recepción)'],
    ['ADMIN_BODEGA', 'Andrés Mendoza (Bodega)'],
    ['ESPECIALISTA', 'Dra. Camila Morales'],
  ] as const)('crea una sesión de demostración con identidad para %s', (rol, nombre) => {
    const sesion = loginDemo('demo@citamed.test', rol);

    expect(sesion).toMatchObject({
      role: rol,
      email: 'demo@citamed.test',
      nombre,
      permisos: permisosPorRol(rol),
    });
    expect(sesion.token).toMatch(new RegExp(`^demo-token-${rol.toLowerCase()}-\\d+$`));
    expect(getSession()).toEqual(sesion);
  });

  it('cierra la sesión y tolera datos corruptos guardados localmente', () => {
    localStorage.setItem('agenda_clinica_session', '{no-json');
    expect(getSession()).toBeNull();
    expect(localStorage.getItem('agenda_clinica_session')).toBeNull();

    loginDemo('demo@citamed.test', 'RECEPCION');
    expect(getSession()).not.toBeNull();
    logout();
    expect(getSession()).toBeNull();
  });
});
