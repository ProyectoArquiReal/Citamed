import { BadRequestException, Inject, Injectable, Optional } from '@nestjs/common';
import * as argon2 from 'argon2';
import {
  CACHE_DISTRIBUIDA,
  CacheDistribuida,
} from '../../../shared/application/ports/cache-distribuida';
import {
  normalizarPermisos,
  PermisoSistema,
} from '../../../shared/auth/permisos';
import { RolUsuarioValor } from '../../auth/domain/value-objects/rol-usuario';
import {
  ADMINISTRACION_REPOSITORY,
  AdministracionRepository,
  EspecialistaAdministrable,
  HorarioLaboralConfig,
  ServicioAdministrable,
  UsuarioAdministrable,
} from '../domain/administracion.types';

const HORA_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

function minutosDesde(hora: string): number {
  const [h, m] = hora.split(':').map(Number);
  return h * 60 + m;
}

/**
 * Valida la configuración semanal de jornada laboral de un especialista.
 * Los días siguen la convención JS/PostgreSQL: 0 = Domingo ... 6 = Sábado.
 */
export function validarHorarioLaboral(horario: unknown): HorarioLaboralConfig {
  if (typeof horario !== 'object' || horario === null || Array.isArray(horario)) {
    throw new BadRequestException({
      code: 'INVALID_SCHEDULE',
      message: 'El horario laboral debe enviarse como un objeto.',
    });
  }

  const configuracion = horario as Record<string, unknown>;
  const dias = configuracion.dias;
  const inicio = configuracion.inicio;
  const fin = configuracion.fin;

  if (!Array.isArray(dias) || dias.length === 0) {
    throw new BadRequestException({
      code: 'INVALID_SCHEDULE',
      message: 'Selecciona al menos un día laboral para el especialista.',
    });
  }
  const diasUnicos = Array.from(new Set(dias)).sort((a, b) => Number(a) - Number(b));
  if (
    diasUnicos.some(
      (d) => typeof d !== 'number' || !Number.isInteger(d) || d < 0 || d > 6,
    )
  ) {
    throw new BadRequestException({
      code: 'INVALID_SCHEDULE',
      message: 'Los días laborales deben estar entre 0 (domingo) y 6 (sábado).',
    });
  }
  if (
    typeof inicio !== 'string' ||
    typeof fin !== 'string' ||
    !HORA_REGEX.test(inicio) ||
    !HORA_REGEX.test(fin)
  ) {
    throw new BadRequestException({
      code: 'INVALID_SCHEDULE',
      message: 'Las horas de inicio y fin deben tener el formato HH:MM.',
    });
  }
  if (minutosDesde(fin) <= minutosDesde(inicio)) {
    throw new BadRequestException({
      code: 'INVALID_SCHEDULE',
      message: 'La hora de fin debe ser posterior a la hora de inicio.',
    });
  }
  return {
    dias: diasUnicos as number[],
    inicio,
    fin,
  };
}

/**
 * Servicio de aplicación para la administración integral de una clínica única:
 * usuarios y permisos, especialistas con horarios laborales, y catálogo de servicios.
 */
@Injectable()
export class AdministracionService {
  constructor(
    @Inject(ADMINISTRACION_REPOSITORY)
    private readonly repository: AdministracionRepository,
    @Optional()
    @Inject(CACHE_DISTRIBUIDA)
    private readonly cache?: CacheDistribuida,
  ) {}

  listarUsuarios(consultorioId: string): Promise<UsuarioAdministrable[]> {
    return this.repository.listarUsuarios(consultorioId);
  }

  async crearUsuario(
    consultorioId: string,
    datos: {
      email: string;
      password: string;
      nombreCompleto: string;
      rol: RolUsuarioValor;
      permisos?: string[];
    },
  ): Promise<UsuarioAdministrable> {
    const email = datos.email.trim().toLowerCase();
    const nombreCompleto = datos.nombreCompleto.trim();
    const permisos: PermisoSistema[] = normalizarPermisos(datos.permisos, datos.rol);
    const passwordHash = await argon2.hash(datos.password, { type: argon2.argon2id });

    return this.repository.crearUsuario(consultorioId, {
      email,
      passwordHash,
      nombreCompleto,
      rol: datos.rol,
      permisos,
    });
  }

  async actualizarUsuario(
    consultorioId: string,
    usuarioActualId: string,
    usuarioId: string,
    datos: {
      nombreCompleto?: string;
      rol?: RolUsuarioValor;
      permisos?: string[];
      activo?: boolean;
      password?: string;
    },
  ): Promise<UsuarioAdministrable> {
    if (usuarioActualId === usuarioId && datos.activo === false) {
      throw new BadRequestException({
        code: 'SELF_DEACTIVATION_FORBIDDEN',
        message: 'No puedes desactivar tu propia cuenta mientras tienes sesión activa.',
      });
    }

    const permisosNormalizados =
      datos.permisos !== undefined
        ? normalizarPermisos(datos.permisos, datos.rol ?? 'RECEPCION')
        : undefined;

    const passwordLimpia = datos.password?.trim();
    const passwordHash = passwordLimpia
      ? await argon2.hash(passwordLimpia, { type: argon2.argon2id })
      : undefined;

    return this.repository.actualizarUsuario(consultorioId, usuarioId, {
      ...(datos.nombreCompleto !== undefined
        ? { nombreCompleto: datos.nombreCompleto.trim() }
        : {}),
      ...(datos.rol !== undefined ? { rol: datos.rol } : {}),
      ...(permisosNormalizados !== undefined ? { permisos: permisosNormalizados } : {}),
      ...(datos.activo !== undefined ? { activo: datos.activo } : {}),
      ...(passwordHash !== undefined ? { passwordHash } : {}),
    });
  }

  async desactivarUsuario(
    consultorioId: string,
    usuarioActualId: string,
    usuarioId: string,
  ): Promise<{ id: string }> {
    if (usuarioActualId === usuarioId) {
      throw new BadRequestException({
        code: 'SELF_DEACTIVATION_FORBIDDEN',
        message: 'No puedes desactivar tu propia cuenta.',
      });
    }
    return this.repository.desactivarUsuario(consultorioId, usuarioId);
  }

  listarEspecialistas(consultorioId: string): Promise<EspecialistaAdministrable[]> {
    return this.repository.listarEspecialistas(consultorioId);
  }

  async crearEspecialista(
    consultorioId: string,
    datos: {
      registroProfesional: string;
      nombreCompleto: string;
      especialidad: string;
      sillonOCabina?: string;
      horarioLaboral: HorarioLaboralConfig;
    },
  ): Promise<EspecialistaAdministrable> {
    const horarioValidado = validarHorarioLaboral(datos.horarioLaboral);
    const creado = await this.repository.crearEspecialista(consultorioId, {
      registroProfesional: datos.registroProfesional.trim().toUpperCase(),
      nombreCompleto: datos.nombreCompleto.trim(),
      especialidad: datos.especialidad.trim(),
      sillonOCabina: datos.sillonOCabina?.trim() || null,
      horarioLaboral: horarioValidado,
    });
    await this.invalidarCacheCatalogo(consultorioId, 'especialistas');
    return creado;
  }

  async actualizarEspecialista(
    consultorioId: string,
    especialistaId: string,
    datos: {
      registroProfesional?: string;
      nombreCompleto?: string;
      especialidad?: string;
      sillonOCabina?: string;
      horarioLaboral?: HorarioLaboralConfig;
      activo?: boolean;
    },
  ): Promise<EspecialistaAdministrable> {
    const horarioValidado = datos.horarioLaboral
      ? validarHorarioLaboral(datos.horarioLaboral)
      : undefined;

    const actualizado = await this.repository.actualizarEspecialista(
      consultorioId,
      especialistaId,
      {
        ...(datos.registroProfesional !== undefined
          ? { registroProfesional: datos.registroProfesional.trim().toUpperCase() }
          : {}),
        ...(datos.nombreCompleto !== undefined
          ? { nombreCompleto: datos.nombreCompleto.trim() }
          : {}),
        ...(datos.especialidad !== undefined
          ? { especialidad: datos.especialidad.trim() }
          : {}),
        ...(datos.sillonOCabina !== undefined
          ? { sillonOCabina: datos.sillonOCabina.trim() || null }
          : {}),
        ...(horarioValidado ? { horarioLaboral: horarioValidado } : {}),
        ...(datos.activo !== undefined ? { activo: datos.activo } : {}),
      },
    );
    await this.invalidarCacheCatalogo(consultorioId, 'especialistas');
    return actualizado;
  }

  async actualizarHorarioEspecialista(
    consultorioId: string,
    especialistaId: string,
    horarioLaboral: HorarioLaboralConfig,
  ): Promise<EspecialistaAdministrable> {
    const horarioValidado = validarHorarioLaboral(horarioLaboral);
    const actualizado = await this.repository.actualizarEspecialista(
      consultorioId,
      especialistaId,
      { horarioLaboral: horarioValidado },
    );
    await this.invalidarCacheCatalogo(consultorioId, 'especialistas');
    return actualizado;
  }

  async desactivarEspecialista(
    consultorioId: string,
    especialistaId: string,
  ): Promise<{ id: string }> {
    const resultado = await this.repository.desactivarEspecialista(
      consultorioId,
      especialistaId,
    );
    await this.invalidarCacheCatalogo(consultorioId, 'especialistas');
    return resultado;
  }

  listarServicios(consultorioId: string): Promise<ServicioAdministrable[]> {
    return this.repository.listarServicios(consultorioId);
  }

  async crearServicio(
    consultorioId: string,
    datos: {
      codigo: string;
      nombre: string;
      descripcion?: string;
      tipo: 'VALORACION' | 'PROCEDIMIENTO';
      duracionMinutos: number;
      precioBase: number;
      requiereInsumos?: boolean;
    },
  ): Promise<ServicioAdministrable> {
    const creado = await this.repository.crearServicio(consultorioId, {
      codigo: datos.codigo.trim().toUpperCase(),
      nombre: datos.nombre.trim(),
      descripcion: datos.descripcion?.trim() || null,
      tipo: datos.tipo,
      duracionMinutos: Number(datos.duracionMinutos),
      precioBase: Number(datos.precioBase),
      requiereInsumos:
        datos.requiereInsumos ?? datos.tipo === 'PROCEDIMIENTO',
    });
    await this.invalidarCacheCatalogo(consultorioId, 'servicios');
    return creado;
  }

  async actualizarServicio(
    consultorioId: string,
    servicioId: string,
    datos: {
      nombre?: string;
      descripcion?: string;
      tipo?: 'VALORACION' | 'PROCEDIMIENTO';
      duracionMinutos?: number;
      precioBase?: number;
      requiereInsumos?: boolean;
      activo?: boolean;
    },
  ): Promise<ServicioAdministrable> {
    const actualizado = await this.repository.actualizarServicio(
      consultorioId,
      servicioId,
      {
        ...(datos.nombre !== undefined ? { nombre: datos.nombre.trim() } : {}),
        ...(datos.descripcion !== undefined
          ? { descripcion: datos.descripcion.trim() || null }
          : {}),
        ...(datos.tipo !== undefined ? { tipo: datos.tipo } : {}),
        ...(datos.duracionMinutos !== undefined
          ? { duracionMinutos: Number(datos.duracionMinutos) }
          : {}),
        ...(datos.precioBase !== undefined
          ? { precioBase: Number(datos.precioBase) }
          : {}),
        ...(datos.requiereInsumos !== undefined
          ? { requiereInsumos: datos.requiereInsumos }
          : {}),
        ...(datos.activo !== undefined ? { activo: datos.activo } : {}),
      },
    );
    await this.invalidarCacheCatalogo(consultorioId, 'servicios');
    return actualizado;
  }

  async desactivarServicio(
    consultorioId: string,
    servicioId: string,
  ): Promise<{ id: string }> {
    const resultado = await this.repository.desactivarServicio(
      consultorioId,
      servicioId,
    );
    await this.invalidarCacheCatalogo(consultorioId, 'servicios');
    return resultado;
  }

  private async invalidarCacheCatalogo(
    consultorioId: string,
    recurso: 'especialistas' | 'servicios',
  ): Promise<void> {
    await this.cache?.eliminar(`catalogo:${consultorioId}:${recurso}`);
  }
}
