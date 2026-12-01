import axios from 'axios';
import type { AuthSession } from '../types/auth';

const SESSION_KEY = 'agenda_clinica_session';

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3000/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

export function getSession(): AuthSession | null {
  const raw = localStorage.getItem(SESSION_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthSession;
  } catch {
    localStorage.removeItem(SESSION_KEY);
    return null;
  }
}

export function saveSession(session: AuthSession): void {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearSession(): void {
  localStorage.removeItem(SESSION_KEY);
}

// Centraliza el JWT en todas las solicitudes para que cada servicio no repita la cabecera Authorization.
api.interceptors.request.use((config) => {
  const session = getSession();
  if (session?.token) {
    config.headers.Authorization = `Bearer ${session.token}`;
  }
  return config;
});

// Marca que lee AvisoSesionExpirada para explicar en /login por qué se cerró la sesión.
export const SESION_EXPIRADA_KEY = 'agenda_clinica_sesion_expirada';

// Interceptor: un 401 significa token vencido o inválido → se cierra la sesión y se vuelve a /login.
// Excepciones: el propio login (401 = contraseña incorrecta) y el modo de datos de prueba (token falso).
api.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    const esLogin = axios.isAxiosError(error) && error.config?.url === '/auth/login';
    const modoPrueba = import.meta.env.VITE_USE_MOCKS === 'true';
    if (axios.isAxiosError(error) && error.response?.status === 401 && !esLogin && !modoPrueba) {
      clearSession();
      sessionStorage.setItem(SESION_EXPIRADA_KEY, '1');
      if (window.location.pathname !== '/login') window.location.assign('/login');
    }
    return Promise.reject(error);
  },
);