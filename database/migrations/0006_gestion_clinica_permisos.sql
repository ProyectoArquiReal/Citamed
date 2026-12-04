-- ============================================================================
-- MIGRACIÓN 0006: Permisos granulares y gestión integral para clínica única
-- ============================================================================
-- Añade soporte de permisos granulares por usuario (TEXT[]) para administrar
-- accesos sin perder compatibilidad con los roles base del esquema original.

BEGIN;

-- Columna de permisos explícitos por usuario (ej: agenda:ver, inventario:gestionar).
ALTER TABLE usuarios
    ADD COLUMN IF NOT EXISTS permisos TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- Asigna permisos iniciales coherentes con el rol de cada usuario existente
-- solo cuando aún no tienen permisos personalizados configurados.
UPDATE usuarios
SET permisos = CASE rol
    WHEN 'OWNER' THEN ARRAY[
        'agenda:ver',
        'agenda:gestionar',
        'citas:agendar',
        'inventario:ver',
        'inventario:gestionar',
        'especialistas:gestionar',
        'servicios:gestionar',
        'usuarios:gestionar'
    ]::TEXT[]
    WHEN 'ADMIN' THEN ARRAY[
        'agenda:ver',
        'agenda:gestionar',
        'citas:agendar',
        'inventario:ver',
        'inventario:gestionar',
        'especialistas:gestionar',
        'servicios:gestionar',
        'usuarios:gestionar'
    ]::TEXT[]
    WHEN 'ADMIN_BODEGA' THEN ARRAY[
        'agenda:ver',
        'inventario:ver',
        'inventario:gestionar',
        'servicios:gestionar'
    ]::TEXT[]
    WHEN 'ESPECIALISTA' THEN ARRAY[
        'agenda:ver',
        'agenda:gestionar'
    ]::TEXT[]
    ELSE ARRAY[
        'agenda:ver',
        'agenda:gestionar',
        'citas:agendar',
        'inventario:ver'
    ]::TEXT[]
END
WHERE cardinality(permisos) = 0;

-- Garantiza que el rol de autenticación pueda leer permisos durante login
-- cuando exista el usuario dedicado agenda_auth en entornos productivos.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'agenda_auth') THEN
        EXECUTE 'GRANT SELECT (permisos) ON public.usuarios TO agenda_auth';
    END IF;
END
$$;

COMMIT;
