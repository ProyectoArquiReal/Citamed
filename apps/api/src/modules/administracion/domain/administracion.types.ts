import { PermisoSistema } from '../../../shared/auth/permisos';
import { RolUsuarioValor } from '../../auth/domain/value-objects/rol-usuario';

export interface HorarioLaboralConfig {
  dias: number[];
  inicio: string;
  fin: string;
}

export interface UsuarioAdministrable {
  id: string;
  email: string;
  nombreCompleto: string;
  rol: RolUsuarioValor;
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
  horarioLaboral: HorarioLaboralConfig;
  activo: boolean;
}

export interface ServicioAdministrable {
  id: string;
  codigo: string;
  nombre: string;
  descripcion: string | null;
  tipo: 'VALORACION' | 'PROCEDIMIENTO';
  duracionMinutos: number;
  precioBase: number;
  requiereInsumos: boolean;
  activo: boolean;
}

export interface CrearUsuarioAdminInput {
  email: string;
  passwordHash: string;
  nombreCompleto: string;
  rol: RolUsuarioValor;
  permisos: PermisoSistema[];
}

export interface ActualizarUsuarioAdminInput {
  nombreCompleto?: string;
  rol?: RolUsuarioValor;
  permisos?: PermisoSistema[];
  activo?: boolean;
  passwordHash?: string;
}

export interface CrearEspecialistaInput {
  registroProfesional: string;
  nombreCompleto: string;
  especialidad: string;
  sillonOCabina: string | null;
  horarioLaboral: HorarioLaboralConfig;
}

export interface ActualizarEspecialistaInput {
  registroProfesional?: string;
  nombreCompleto?: string;
  especialidad?: string;
  sillonOCabina?: string | null;
  horarioLaboral?: HorarioLaboralConfig;
  activo?: boolean;
}

export interface CrearServicioInput {
  codigo: string;
  nombre: string;
  descripcion: string | null;
  tipo: 'VALORACION' | 'PROCEDIMIENTO';
  duracionMinutos: number;
  precioBase: number;
  requiereInsumos: boolean;
}

export interface ActualizarServicioInput {
  nombre?: string;
  descripcion?: string | null;
  tipo?: 'VALORACION' | 'PROCEDIMIENTO';
  duracionMinutos?: number;
  precioBase?: number;
  requiereInsumos?: boolean;
  activo?: boolean;
}

export interface AdministracionRepository {
  listarUsuarios(consultorioId: string): Promise<UsuarioAdministrable[]>;
  crearUsuario(
    consultorioId: string,
    datos: CrearUsuarioAdminInput,
  ): Promise<UsuarioAdministrable>;
  actualizarUsuario(
    consultorioId: string,
    usuarioId: string,
    datos: ActualizarUsuarioAdminInput,
  ): Promise<UsuarioAdministrable>;
  desactivarUsuario(consultorioId: string, usuarioId: string): Promise<{ id: string }>;

  listarEspecialistas(consultorioId: string): Promise<EspecialistaAdministrable[]>;
  crearEspecialista(
    consultorioId: string,
    datos: CrearEspecialistaInput,
  ): Promise<EspecialistaAdministrable>;
  actualizarEspecialista(
    consultorioId: string,
    especialistaId: string,
    datos: ActualizarEspecialistaInput,
  ): Promise<EspecialistaAdministrable>;
  desactivarEspecialista(
    consultorioId: string,
    especialistaId: string,
  ): Promise<{ id: string }>;

  listarServicios(consultorioId: string): Promise<ServicioAdministrable[]>;
  crearServicio(
    consultorioId: string,
    datos: CrearServicioInput,
  ): Promise<ServicioAdministrable>;
  actualizarServicio(
    consultorioId: string,
    servicioId: string,
    datos: ActualizarServicioInput,
  ): Promise<ServicioAdministrable>;
  desactivarServicio(consultorioId: string, servicioId: string): Promise<{ id: string }>;
}

export const ADMINISTRACION_REPOSITORY = Symbol('ADMINISTRACION_REPOSITORY');
