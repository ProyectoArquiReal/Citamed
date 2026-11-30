export interface DatosUsuarioAutenticado {
  sub: string;
  consultorioId: string;
  email: string;
  rol: string;
}

export type AuthUserPayload = DatosUsuarioAutenticado;
