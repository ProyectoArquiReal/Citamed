import { api } from './api';
import type { ApiDataResponse } from '../types/agenda';
import type {
  ActualizarEspecialistaPayload,
  ActualizarServicioPayload,
  ActualizarUsuarioAdminPayload,
  CrearEspecialistaPayload,
  CrearServicioPayload,
  CrearUsuarioAdminPayload,
  DefinicionPermiso,
  EspecialistaAdministrable,
  ServicioAdministrable,
  UsuarioAdministrable,
} from '../types/admin';
import { ESPECIALISTAS_MOCK, SERVICIOS_MOCK } from '../mocks/agendaMock';
import { esperar, USANDO_MOCKS } from './citasService';
import { permisosPorRol } from './authService';

export const CATALOGO_PERMISOS_LOCAL: DefinicionPermiso[] = [
  {
    clave: 'agenda:ver',
    modulo: 'Agenda',
    etiqueta: 'Ver agenda y reportes',
    descripcion: 'Consultar citas por día, semana, mes, año y exportar CSV.',
  },
  {
    clave: 'agenda:gestionar',
    modulo: 'Agenda',
    etiqueta: 'Gestionar estados de citas',
    descripcion: 'Marcar citas como completadas o cancelar citas reservadas.',
  },
  {
    clave: 'citas:agendar',
    modulo: 'Agendamiento',
    etiqueta: 'Agendar nuevas citas',
    descripcion: 'Crear reservas para pacientes usando el calendario clínico.',
  },
  {
    clave: 'inventario:ver',
    modulo: 'Inventario',
    etiqueta: 'Consultar inventario',
    descripcion: 'Visualizar insumos, alertas de stock y recetas clínicas.',
  },
  {
    clave: 'inventario:gestionar',
    modulo: 'Inventario',
    etiqueta: 'Administrar productos y stock',
    descripcion: 'Crear, editar, eliminar insumos, reponer stock y editar recetas.',
  },
  {
    clave: 'horarios:gestionar',
    modulo: 'Clínica',
    etiqueta: 'Configurar horarios de especialistas',
    descripcion: 'Consultar especialistas y actualizar sus jornadas laborales.',
  },
  {
    clave: 'especialistas:gestionar',
    modulo: 'Clínica',
    etiqueta: 'Gestionar especialistas y horarios',
    descripcion: 'Añadir o retirar especialistas y configurar sus jornadas laborales.',
  },
  {
    clave: 'servicios:gestionar',
    modulo: 'Clínica',
    etiqueta: 'Gestionar servicios clínicos',
    descripcion: 'Crear, editar o desactivar valoraciones y procedimientos.',
  },
  {
    clave: 'usuarios:gestionar',
    modulo: 'Seguridad',
    etiqueta: 'Administrar usuarios y permisos',
    descripcion: 'Registrar personal, cambiar roles y conceder o revocar permisos.',
  },
];

// Estado en memoria para modo pruebas sin backend (VITE_USE_MOCKS=true).
const usuariosMock: UsuarioAdministrable[] = [
  {
    id: 'usr-001',
    email: 'admin@sonrisaintegral.ec',
    nombreCompleto: 'Dirección Clínica (Propietario)',
    rol: 'OWNER',
    permisos: permisosPorRol('OWNER'),
    activo: true,
    ultimoAcceso: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  },
  {
    id: 'usr-002',
    email: 'recepcion@sonrisaintegral.ec',
    nombreCompleto: 'Valeria Cevallos (Recepción)',
    rol: 'RECEPCION',
    permisos: permisosPorRol('RECEPCION'),
    activo: true,
    ultimoAcceso: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  },
  {
    id: 'usr-003',
    email: 'bodega@sonrisaintegral.ec',
    nombreCompleto: 'Andrés Mendoza (Admin Bodega)',
    rol: 'ADMIN_BODEGA',
    permisos: permisosPorRol('ADMIN_BODEGA'),
    activo: true,
    ultimoAcceso: null,
    createdAt: new Date().toISOString(),
  },
];

const especialistasAdminMock: EspecialistaAdministrable[] = ESPECIALISTAS_MOCK.map(
  (e, idx) => ({
    id: e.id,
    registroProfesional: `MSP-OD-10${idx + 48}`,
    nombreCompleto: e.nombreCompleto,
    especialidad: e.especialidad,
    sillonOCabina: `Sillón ${idx + 1}`,
    horarioLaboral: e.horarioLaboral ?? { dias: [1, 2, 3, 4, 5], inicio: '08:30', fin: '17:30' },
    activo: true,
  }),
);

const serviciosAdminMock: ServicioAdministrable[] = SERVICIOS_MOCK.map((s) => ({
  id: s.id,
  codigo: s.codigo,
  nombre: s.nombre,
  descripcion: s.descripcion,
  tipo: s.tipo,
  duracionMinutos: s.duracionMinutos,
  precioBase: s.precioBase,
  requiereInsumos: s.requiereInsumos,
  activo: true,
}));

export async function listarPermisosCatalogo(): Promise<DefinicionPermiso[]> {
  if (USANDO_MOCKS) return CATALOGO_PERMISOS_LOCAL;
  const res = await api.get<ApiDataResponse<DefinicionPermiso[]>>('/admin/permisos');
  return res.data.data;
}

// --- Usuarios y Permisos ---

export async function listarUsuariosAdmin(): Promise<UsuarioAdministrable[]> {
  if (USANDO_MOCKS) {
    await esperar(250);
    return usuariosMock.map((u) => ({ ...u, permisos: [...u.permisos] }));
  }
  const res = await api.get<ApiDataResponse<UsuarioAdministrable[]>>('/admin/usuarios');
  return res.data.data;
}

export async function crearUsuarioAdmin(
  payload: CrearUsuarioAdminPayload,
): Promise<UsuarioAdministrable> {
  if (USANDO_MOCKS) {
    await esperar(250);
    const nuevo: UsuarioAdministrable = {
      id: crypto.randomUUID(),
      email: payload.email.trim().toLowerCase(),
      nombreCompleto: payload.nombreCompleto.trim(),
      rol: payload.rol,
      permisos:
        payload.permisos && payload.permisos.length > 0
          ? [...payload.permisos]
          : permisosPorRol(payload.rol),
      activo: true,
      ultimoAcceso: null,
      createdAt: new Date().toISOString(),
    };
    usuariosMock.push(nuevo);
    return { ...nuevo };
  }
  const res = await api.post<ApiDataResponse<UsuarioAdministrable>>('/admin/usuarios', payload);
  return res.data.data;
}

export async function actualizarUsuarioAdmin(
  id: string,
  payload: ActualizarUsuarioAdminPayload,
): Promise<UsuarioAdministrable> {
  if (USANDO_MOCKS) {
    await esperar(200);
    const idx = usuariosMock.findIndex((u) => u.id === id);
    if (idx < 0) throw new Error('Usuario no encontrado');
    const { password, ...datos } = payload;
    if (password !== undefined && password.length < 8) {
      throw new Error('La contraseña debe tener al menos 8 caracteres.');
    }
    usuariosMock[idx] = {
      ...usuariosMock[idx],
      ...datos,
      permisos: payload.permisos ?? usuariosMock[idx].permisos,
    };
    return { ...usuariosMock[idx] };
  }
  const body: ActualizarUsuarioAdminPayload = { ...payload };
  if (!body.password?.trim()) {
    delete body.password;
  }
  const res = await api.patch<ApiDataResponse<UsuarioAdministrable>>(
    `/admin/usuarios/${encodeURIComponent(id)}`,
    body,
  );
  return res.data.data;
}

export async function desactivarUsuarioAdmin(id: string): Promise<{ id: string }> {
  if (USANDO_MOCKS) {
    await esperar(200);
    const u = usuariosMock.find((item) => item.id === id);
    if (u) u.activo = false;
    return { id };
  }
  const res = await api.delete<ApiDataResponse<{ id: string }>>(
    `/admin/usuarios/${encodeURIComponent(id)}`,
  );
  return res.data.data;
}

// --- Especialistas y Horarios ---

export async function listarEspecialistasAdmin(): Promise<EspecialistaAdministrable[]> {
  if (USANDO_MOCKS) {
    await esperar(250);
    return especialistasAdminMock.map((e) => ({
      ...e,
      horarioLaboral: { ...e.horarioLaboral, dias: [...e.horarioLaboral.dias] },
    }));
  }
  const res = await api.get<ApiDataResponse<EspecialistaAdministrable[]>>(
    '/admin/especialistas',
  );
  return res.data.data;
}

export async function crearEspecialistaAdmin(
  payload: CrearEspecialistaPayload,
): Promise<EspecialistaAdministrable> {
  if (USANDO_MOCKS) {
    await esperar(250);
    const nuevo: EspecialistaAdministrable = {
      id: crypto.randomUUID(),
      registroProfesional: payload.registroProfesional.trim().toUpperCase(),
      nombreCompleto: payload.nombreCompleto.trim(),
      especialidad: payload.especialidad.trim(),
      sillonOCabina: payload.sillonOCabina?.trim() || null,
      horarioLaboral: payload.horarioLaboral,
      activo: true,
    };
    especialistasAdminMock.push(nuevo);
    ESPECIALISTAS_MOCK.push({
      id: nuevo.id,
      nombreCompleto: nuevo.nombreCompleto,
      especialidad: nuevo.especialidad,
      horarioLaboral: nuevo.horarioLaboral,
    });
    return { ...nuevo };
  }
  const res = await api.post<ApiDataResponse<EspecialistaAdministrable>>(
    '/admin/especialistas',
    payload,
  );
  return res.data.data;
}

export async function actualizarEspecialistaAdmin(
  id: string,
  payload: ActualizarEspecialistaPayload,
): Promise<EspecialistaAdministrable> {
  if (USANDO_MOCKS) {
    await esperar(200);
    const idx = especialistasAdminMock.findIndex((e) => e.id === id);
    if (idx < 0) throw new Error('Especialista no encontrado');
    especialistasAdminMock[idx] = {
      ...especialistasAdminMock[idx],
      ...payload,
      sillonOCabina:
        payload.sillonOCabina !== undefined
          ? payload.sillonOCabina || null
          : especialistasAdminMock[idx].sillonOCabina,
    };
    const mockIdx = ESPECIALISTAS_MOCK.findIndex((e) => e.id === id);
    if (mockIdx >= 0) {
      ESPECIALISTAS_MOCK[mockIdx] = {
        ...ESPECIALISTAS_MOCK[mockIdx],
        nombreCompleto: especialistasAdminMock[idx].nombreCompleto,
        especialidad: especialistasAdminMock[idx].especialidad,
        horarioLaboral: especialistasAdminMock[idx].horarioLaboral,
      };
    }
    return { ...especialistasAdminMock[idx] };
  }
  const res = await api.patch<ApiDataResponse<EspecialistaAdministrable>>(
    `/admin/especialistas/${encodeURIComponent(id)}`,
    payload,
  );
  return res.data.data;
}

export async function actualizarHorarioEspecialistaAdmin(
  id: string,
  horarioLaboral: EspecialistaAdministrable['horarioLaboral'],
): Promise<EspecialistaAdministrable> {
  if (USANDO_MOCKS) {
    await esperar(200);
    const idx = especialistasAdminMock.findIndex((e) => e.id === id);
    if (idx < 0) throw new Error('No se encontró el especialista.');
    especialistasAdminMock[idx] = {
      ...especialistasAdminMock[idx],
      horarioLaboral: {
        ...horarioLaboral,
        dias: [...horarioLaboral.dias],
      },
    };
    const mockIdx = ESPECIALISTAS_MOCK.findIndex((e) => e.id === id);
    if (mockIdx >= 0) {
      ESPECIALISTAS_MOCK[mockIdx] = {
        ...ESPECIALISTAS_MOCK[mockIdx],
        horarioLaboral: especialistasAdminMock[idx].horarioLaboral,
      };
    }
    return {
      ...especialistasAdminMock[idx],
      horarioLaboral: { ...especialistasAdminMock[idx].horarioLaboral, dias: [...horarioLaboral.dias] },
    };
  }
  const res = await api.patch<ApiDataResponse<EspecialistaAdministrable>>(
    `/admin/especialistas/${encodeURIComponent(id)}/horario`,
    { horarioLaboral },
  );
  return res.data.data;
}

export async function desactivarEspecialistaAdmin(id: string): Promise<{ id: string }> {
  if (USANDO_MOCKS) {
    await esperar(200);
    const e = especialistasAdminMock.find((item) => item.id === id);
    if (e) e.activo = false;
    return { id };
  }
  const res = await api.delete<ApiDataResponse<{ id: string }>>(
    `/admin/especialistas/${encodeURIComponent(id)}`,
  );
  return res.data.data;
}

// --- Servicios Clínicos ---

export async function listarServiciosAdmin(): Promise<ServicioAdministrable[]> {
  if (USANDO_MOCKS) {
    await esperar(250);
    return serviciosAdminMock.map((s) => ({ ...s }));
  }
  const res = await api.get<ApiDataResponse<ServicioAdministrable[]>>('/admin/servicios');
  return res.data.data;
}

export async function crearServicioAdmin(
  payload: CrearServicioPayload,
): Promise<ServicioAdministrable> {
  if (USANDO_MOCKS) {
    await esperar(250);
    const nuevo: ServicioAdministrable = {
      id: crypto.randomUUID(),
      codigo: payload.codigo.trim().toUpperCase(),
      nombre: payload.nombre.trim(),
      descripcion: payload.descripcion?.trim() || null,
      tipo: payload.tipo,
      duracionMinutos: Number(payload.duracionMinutos),
      precioBase: Number(payload.precioBase),
      requiereInsumos: payload.requiereInsumos ?? payload.tipo === 'PROCEDIMIENTO',
      activo: true,
    };
    serviciosAdminMock.push(nuevo);
    SERVICIOS_MOCK.push({
      id: nuevo.id,
      codigo: nuevo.codigo,
      nombre: nuevo.nombre,
      descripcion: nuevo.descripcion ?? '',
      duracionMinutos: nuevo.duracionMinutos,
      tipo: nuevo.tipo,
      precioBase: nuevo.precioBase,
      requiereInsumos: nuevo.requiereInsumos,
    });
    return { ...nuevo };
  }
  const res = await api.post<ApiDataResponse<ServicioAdministrable>>(
    '/admin/servicios',
    payload,
  );
  return res.data.data;
}

export async function actualizarServicioAdmin(
  id: string,
  payload: ActualizarServicioPayload,
): Promise<ServicioAdministrable> {
  if (USANDO_MOCKS) {
    await esperar(200);
    const idx = serviciosAdminMock.findIndex((s) => s.id === id);
    if (idx < 0) throw new Error('Servicio no encontrado');
    serviciosAdminMock[idx] = {
      ...serviciosAdminMock[idx],
      ...payload,
      descripcion:
        payload.descripcion !== undefined
          ? payload.descripcion || null
          : serviciosAdminMock[idx].descripcion,
    };
    return { ...serviciosAdminMock[idx] };
  }
  const res = await api.patch<ApiDataResponse<ServicioAdministrable>>(
    `/admin/servicios/${encodeURIComponent(id)}`,
    payload,
  );
  return res.data.data;
}

export async function desactivarServicioAdmin(id: string): Promise<{ id: string }> {
  if (USANDO_MOCKS) {
    await esperar(200);
    const s = serviciosAdminMock.find((item) => item.id === id);
    if (s) s.activo = false;
    return { id };
  }
  const res = await api.delete<ApiDataResponse<{ id: string }>>(
    `/admin/servicios/${encodeURIComponent(id)}`,
  );
  return res.data.data;
}
