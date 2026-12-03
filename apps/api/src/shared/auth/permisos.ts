/**
 * Catálogo centralizado de permisos granulares del sistema (instancia clínica única).
 * Permite asignar o revocar capacidades por usuario más allá de su rol base.
 */
export const PERMISOS_SISTEMA = [
  'agenda:ver',
  'agenda:gestionar',
  'citas:agendar',
  'inventario:ver',
  'inventario:gestionar',
  'especialistas:gestionar',
  'horarios:gestionar',
  'servicios:gestionar',
  'usuarios:gestionar',
] as const;

export type PermisoSistema = (typeof PERMISOS_SISTEMA)[number];

export interface DefinicionPermiso {
  clave: PermisoSistema;
  modulo: string;
  etiqueta: string;
  descripcion: string;
}

/**
 * Metadatos legibles para construir la matriz de permisos en la UI administrativa.
 */
export const CATALOGO_PERMISOS: readonly DefinicionPermiso[] = [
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
    clave: 'especialistas:gestionar',
    modulo: 'Clínica',
    etiqueta: 'Gestionar especialistas',
    descripcion: 'Añadir, editar y retirar especialistas de la clínica.',
  },
  {
    clave: 'horarios:gestionar',
    modulo: 'Clínica',
    etiqueta: 'Configurar horarios de especialistas',
    descripcion: 'Consultar especialistas y actualizar sus jornadas laborales.',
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
] as const;

const CONJUNTO_PERMISOS = new Set<string>(PERMISOS_SISTEMA);

/**
 * Devuelve los permisos base correspondientes a un rol cuando el usuario
 * no tiene una lista personalizada persistida en base de datos.
 */
export function permisosPorDefectoParaRol(rol: string): PermisoSistema[] {
  switch (rol) {
    case 'OWNER':
    case 'ADMIN':
      return [...PERMISOS_SISTEMA];
    case 'ADMIN_BODEGA':
      return [
        'agenda:ver',
        'inventario:ver',
        'inventario:gestionar',
        'servicios:gestionar',
      ];
    case 'ESPECIALISTA':
      return ['agenda:ver', 'agenda:gestionar'];
    case 'RECEPCION':
    case 'RECEPCIONISTA':
      return [
        'agenda:ver',
        'agenda:gestionar',
        'citas:agendar',
        'inventario:ver',
        'horarios:gestionar',
      ];
    default:
      return [
        'agenda:ver',
        'agenda:gestionar',
        'citas:agendar',
        'inventario:ver',
      ];
  }
}

/**
 * Filtra y normaliza una lista arbitraria de cadenas dejando únicamente permisos válidos.
 */
export function normalizarPermisos(permisos: readonly string[] | undefined, rol: string): PermisoSistema[] {
  if (!permisos || permisos.length === 0) {
    return permisosPorDefectoParaRol(rol);
  }
  const validos = permisos.filter((p): p is PermisoSistema => CONJUNTO_PERMISOS.has(p));
  return Array.from(new Set(validos));
}

/**
 * Evalúa si un usuario autenticado posee un permiso específico.
 * OWNER y ADMIN conservan acceso completo para evitar bloqueos administrativos.
 */
export function tienePermiso(
  usuario: { rol: string; permisos?: readonly string[] },
  permiso: PermisoSistema,
): boolean {
  if (usuario.rol === 'OWNER' || usuario.rol === 'ADMIN') {
    return true;
  }
  const efectivos = normalizarPermisos(usuario.permisos, usuario.rol);
  return efectivos.includes(permiso);
}
