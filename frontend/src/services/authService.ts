import { api, saveSession, clearSession, getSession } from './api';
import type {
  AuthSession,
  LoginRequest,
  LoginResponse,
  PermisoSistema,
  RegisterRequest,
  UserRole,
} from '../types/auth';

const TODOS_LOS_PERMISOS: PermisoSistema[] = [
  'agenda:ver',
  'agenda:gestionar',
  'citas:agendar',
  'inventario:ver',
  'inventario:gestionar',
  'horarios:gestionar',
  'especialistas:gestionar',
  'servicios:gestionar',
  'usuarios:gestionar',
];

// Normaliza el enum heredado del backend al rol oficial para que toda la UI use el mismo Lenguaje Ubicuo.
function normalizarRol(rol: string): UserRole {
  if (rol === 'OWNER') return 'OWNER';
  if (rol === 'ADMIN') return 'ADMIN';
  if (rol === 'ADMIN_BODEGA') return 'ADMIN_BODEGA';
  if (rol === 'ESPECIALISTA') return 'ESPECIALISTA';
  if (rol === 'RECEPCIONISTA' || rol === 'RECEPCION') return 'RECEPCION';
  return 'RECEPCION';
}

export function permisosPorRol(rol: UserRole): PermisoSistema[] {
  if (rol === 'OWNER' || rol === 'ADMIN') return [...TODOS_LOS_PERMISOS];
  if (rol === 'ADMIN_BODEGA') {
    return ['agenda:ver', 'inventario:ver', 'inventario:gestionar', 'servicios:gestionar'];
  }
  if (rol === 'ESPECIALISTA') {
    return ['agenda:ver', 'agenda:gestionar'];
  }
  return [
    'agenda:ver',
    'agenda:gestionar',
    'citas:agendar',
    'inventario:ver',
    'horarios:gestionar',
  ];
}

/**
 * Evalúa si la sesión activa cuenta con un permiso específico del sistema.
 */
export function tienePermisoSesion(
  sesion: AuthSession | null,
  permiso: PermisoSistema,
): boolean {
  if (!sesion) return false;
  if (sesion.role === 'OWNER' || sesion.role === 'ADMIN') return true;
  const lista =
    sesion.permisos && sesion.permisos.length > 0
      ? sesion.permisos
      : permisosPorRol(sesion.role);
  return lista.includes(permiso);
}

// POST /api/auth/login → { accessToken, tokenType, expiresIn, user }
export async function login(credentials: LoginRequest): Promise<AuthSession> {
  const { data } = await api.post<LoginResponse>('/auth/login', credentials);
  const role = normalizarRol(data.user.rol);
  const session: AuthSession = {
    token: data.accessToken,
    role,
    email: data.user.email,
    nombre: data.user.nombreCompleto,
    permisos:
      data.user.permisos && data.user.permisos.length > 0
        ? data.user.permisos
        : permisosPorRol(role),
  };
  saveSession(session);
  return session;
}

// POST /api/auth/register → registra una nueva cuenta en la clínica única y abre sesión.
export async function register(payload: RegisterRequest): Promise<AuthSession> {
  const { data } = await api.post<LoginResponse>('/auth/register', payload);
  const role = normalizarRol(data.user.rol);
  const session: AuthSession = {
    token: data.accessToken,
    role,
    email: data.user.email,
    nombre: data.user.nombreCompleto,
    permisos:
      data.user.permisos && data.user.permisos.length > 0
        ? data.user.permisos
        : permisosPorRol(role),
  };
  saveSession(session);
  return session;
}

// Solo para el modo de datos de prueba (VITE_USE_MOCKS === 'true').
export function loginDemo(email: string, role: UserRole): AuthSession {
  const nombres: Record<UserRole, string> = {
    OWNER: 'Dirección Clínica (Demo)',
    ADMIN: 'Administrador Clínica (Demo)',
    RECEPCION: 'Valeria Cevallos (Recepción)',
    ADMIN_BODEGA: 'Andrés Mendoza (Bodega)',
    ESPECIALISTA: 'Dra. Camila Morales',
  };
  const session: AuthSession = {
    token: `demo-token-${role.toLowerCase()}-${Date.now()}`,
    role,
    email,
    nombre: nombres[role],
    permisos: permisosPorRol(role),
  };
  saveSession(session);
  return session;
}

export function logout(): void {
  clearSession();
}

export { getSession };
