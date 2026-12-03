-- ============================================================================
-- MIGRACIÓN 0007: Permiso aislado para gestionar horarios de especialistas
-- ============================================================================
-- Recepción puede ajustar jornadas laborales sin recibir permisos para crear,
-- modificar o desactivar especialistas. OWNER y ADMIN reciben el permiso
-- explícito para que la matriz de permisos refleje su acceso completo.

BEGIN;

UPDATE usuarios
SET permisos = array_append(COALESCE(permisos, ARRAY[]::TEXT[]), 'horarios:gestionar')
WHERE rol::TEXT IN ('RECEPCIONISTA', 'OWNER', 'ADMIN')
  AND NOT (
      COALESCE(permisos, ARRAY[]::TEXT[]) @> ARRAY['horarios:gestionar']::TEXT[]
  );

COMMIT;
