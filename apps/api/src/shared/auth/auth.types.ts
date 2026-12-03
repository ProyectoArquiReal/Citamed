import { PermisoSistema } from './permisos';

export interface DatosUsuarioAutenticado {
  sub: string;
  consultorioId: string;
  email: string;
  rol: string;
  permisos?: PermisoSistema[];
}

export type AuthUserPayload = DatosUsuarioAutenticado;
