import { describe, expect, it } from 'vitest';
import {
  normalizarPermisos,
  permisosPorDefectoParaRol,
  tienePermiso,
} from './permisos';

describe('permisos de horarios de especialistas', () => {
  it('mantiene permisos base para especialistas y roles desconocidos', () => {
    expect(permisosPorDefectoParaRol('ESPECIALISTA')).toEqual([
      'agenda:ver',
      'agenda:gestionar',
    ]);
    expect(permisosPorDefectoParaRol('ROL_DESCONOCIDO')).toEqual([
      'agenda:ver',
      'agenda:gestionar',
      'citas:agendar',
      'inventario:ver',
    ]);
  });

  it('incluye gestión de horarios para recepción, administración y propiedad', () => {
    for (const rol of ['RECEPCION', 'RECEPCIONISTA', 'ADMIN', 'OWNER']) {
      expect(permisosPorDefectoParaRol(rol)).toContain('horarios:gestionar');
    }

    expect(permisosPorDefectoParaRol('RECEPCION')).not.toContain(
      'especialistas:gestionar',
    );
  });

  it('respeta los permisos explícitos y mantiene separado el CRUD de especialistas', () => {
    expect(
      tienePermiso(
        { rol: 'RECEPCION', permisos: ['horarios:gestionar'] },
        'horarios:gestionar',
      ),
    ).toBe(true);
    expect(
      tienePermiso(
        { rol: 'RECEPCION', permisos: ['horarios:gestionar'] },
        'especialistas:gestionar',
      ),
    ).toBe(false);
    expect(
      tienePermiso(
        { rol: 'RECEPCION', permisos: ['agenda:ver'] },
        'horarios:gestionar',
      ),
    ).toBe(false);
  });

  it('normaliza el nuevo permiso sin duplicarlo ni conservar valores desconocidos', () => {
    expect(
      normalizarPermisos(
        ['horarios:gestionar', 'horarios:gestionar', 'permiso:inventado'],
        'RECEPCION',
      ),
    ).toEqual(['horarios:gestionar']);
  });
});

describe('permisos de inventario por rol', () => {
  it('permite lectura a recepción y CRUD a administración y bodega', () => {
    const permisosRecepcion = permisosPorDefectoParaRol('RECEPCIONISTA');
    expect(permisosRecepcion).toContain('inventario:ver');
    expect(permisosRecepcion).not.toContain('inventario:gestionar');

    for (const rol of ['ADMIN', 'ADMIN_BODEGA']) {
      const permisos = permisosPorDefectoParaRol(rol);
      expect(permisos).toContain('inventario:ver');
      expect(permisos).toContain('inventario:gestionar');
    }
  });
});
