import type { HorarioLaboral, TipoServicio } from './agenda';
import type { PermisoSistema, UserRole } from './auth';

export interface DefinicionPermiso {
  clave: PermisoSistema;
  modulo: string;
  etiqueta: string;
  descripcion: string;
}

export interface UsuarioAdministrable {
  id: string;
  email: string;
  nombreCompleto: string;
  rol: UserRole;
  permisos: PermisoSistema[];
  activo: boolean;
  ultimoAcceso: string | null;
  createdAt: string;
}

export interface EspecialistaAdministrable {
  id: string;
  registroProfesional: string;
  nombreCompleto: string;
  especialidad: string;
  sillonOCabina: string | null;
  horarioLaboral: HorarioLaboral;
  activo: boolean;
}

export interface ServicioAdministrable {
  id: string;
  codigo: string;
  nombre: string;
  descripcion: string | null;
  tipo: TipoServicio;
  duracionMinutos: number;
  precioBase: number;
  requiereInsumos: boolean;
  activo: boolean;
}

export interface CrearUsuarioAdminPayload {
  nombreCompleto: string;
  email: string;
  password: string;
  rol: UserRole;
  permisos?: PermisoSistema[];
}

export interface ActualizarUsuarioAdminPayload {
  nombreCompleto?: string;
  rol?: UserRole;
  permisos?: PermisoSistema[];
  activo?: boolean;
  password?: string;
}

export type ActualizarUsuarioAdminRequest = ActualizarUsuarioAdminPayload;

export interface CrearEspecialistaPayload {
  registroProfesional: string;
  nombreCompleto: string;
  especialidad: string;
  sillonOCabina?: string;
  horarioLaboral: HorarioLaboral;
}

export interface ActualizarEspecialistaPayload {
  registroProfesional?: string;
  nombreCompleto?: string;
  especialidad?: string;
  sillonOCabina?: string;
  horarioLaboral?: HorarioLaboral;
  activo?: boolean;
}

export interface CrearServicioPayload {
  codigo: string;
  nombre: string;
  descripcion?: string;
  tipo: TipoServicio;
  duracionMinutos: number;
  precioBase: number;
  requiereInsumos?: boolean;
}

export interface ActualizarServicioPayload {
  nombre?: string;
  descripcion?: string;
  tipo?: TipoServicio;
  duracionMinutos?: number;
  precioBase?: number;
  requiereInsumos?: boolean;
  activo?: boolean;
}
