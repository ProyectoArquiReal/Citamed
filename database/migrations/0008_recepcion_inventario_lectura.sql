-- Normaliza solo los permisos de inventario de la cuenta demo de recepción.
-- Conserva estado, MFA, contraseña y el resto de permisos configurados.
BEGIN;

SELECT set_config(
    'app.current_consultorio_id',
    '01935a00-0000-7000-8000-000000000001',
    TRUE
);

UPDATE usuarios
SET permisos = array_append(
        array_remove(
            array_remove(COALESCE(permisos, ARRAY[]::TEXT[]), 'inventario:gestionar'),
            'inventario:ver'
        ),
        'inventario:ver'
    )
WHERE consultorio_id = '01935a00-0000-7000-8000-000000000001'
  AND email = 'recepcion@sonrisaintegral.ec'
  AND rol::TEXT = 'RECEPCIONISTA'
  AND (
      COALESCE(permisos, ARRAY[]::TEXT[]) @> ARRAY['inventario:gestionar']::TEXT[]
      OR NOT (COALESCE(permisos, ARRAY[]::TEXT[]) @> ARRAY['inventario:ver']::TEXT[])
  );

COMMIT;
