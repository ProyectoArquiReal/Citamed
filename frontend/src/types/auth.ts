export type UserRole =
  | 'OWNER'
  | 'ADMIN'
  | 'RECEPCION'
  | 'ADMIN_BODEGA'
  | 'ESPECIALISTA';

export type PermisoSistema =
  | 'agenda:ver'
  | 'agenda:gestionar'
  | 'citas:agendar'
  | 'inventario:ver'
  | 'inventario:gestionar'
  | 'horarios:gestionar'
  | 'especialistas:gestionar'
  | 'servicios:gestionar'
  | 'usuarios:gestionar';

// Sesión interna guardada en localStorage (la usa el interceptor JWT de api.ts).
export interface AuthSession {
  token: string;
  role: UserRole;
  email: string;
  nombre?: string;
  permisos?: PermisoSistema[];
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  nombreCompleto: string;
  email: string;
  password: string;
  rol?: 'RECEPCION' | 'ADMIN_BODEGA' | 'ESPECIALISTA';
}

// Respuesta oficial de POST /api/auth/login y POST /api/auth/register.
export interface LoginResponse {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  user: {
    id: string;
    consultorioId: string;
    email: string;
    nombreCompleto: string;
    rol: string;
    permisos?: PermisoSistema[];
  };
}
