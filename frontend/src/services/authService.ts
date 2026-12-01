import { api, saveSession, clearSession, getSession } from './api';
import type { AuthSession, LoginRequest, LoginResponse, UserRole } from '../types/auth';

// Normaliza el enum heredado del backend al rol oficial para que toda la UI use el mismo Lenguaje Ubicuo.
function normalizarRol(rol: string): UserRole {
  return rol === 'ADMIN_BODEGA' ? 'ADMIN_BODEGA' : 'RECEPCION';
}

// POST /api/auth/login → { accessToken, tokenType, expiresIn, user } (contrato oficial, Confluence 00 §1.1).
// Se traduce a la sesión interna que usa el interceptor de api.ts para adjuntar el Bearer JWT.
export async function login(credentials: LoginRequest): Promise<AuthSession> {
  const { data } = await api.post<LoginResponse>('/auth/login', credentials);
  const session: AuthSession = {
    token: data.accessToken,
    role: normalizarRol(data.user.rol),
    email: data.user.email,
    nombre: data.user.nombreCompleto,
  };
  saveSession(session);
  return session;
}

// Solo para el modo de datos de prueba (VITE_USE_MOCKS === 'true'): genera un token falso
// que el backend real rechazaría con 401.
export function loginDemo(email: string, role: UserRole): AuthSession {
  const session: AuthSession = {
    token: `demo-token-${role.toLowerCase()}-${Date.now()}`,
    role,
    email,
    nombre: role === 'RECEPCION' ? 'Recepción Clínica' : 'Administrador de Bodega',
  };
  saveSession(session);
  return session;
}

export function logout(): void {
  clearSession();
}

export { getSession };
