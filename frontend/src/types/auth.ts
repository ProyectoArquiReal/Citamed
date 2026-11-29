export type UserRole = 'RECEPCION' | 'ADMIN_BODEGA';

// Sesión interna guardada en localStorage (la usa el interceptor JWT de api.ts).
export interface AuthSession {
  token: string;
  role: UserRole;
  email: string;
  nombre?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

// Respuesta oficial de POST /api/auth/login (Confluence 00 §1.1).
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
  };
}
