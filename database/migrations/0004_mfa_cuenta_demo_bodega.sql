-- El usuario de demostración de Bodega no puede quedar con MFA habilitado:
-- esta versión no implementa el segundo factor. La actualización está limitada
-- a la cuenta demo documentada y no altera las demás cuentas del consultorio.
BEGIN;

UPDATE usuarios
SET mfa_habilitado = FALSE,
    updated_at = NOW()
WHERE id = '01935a00-0000-7000-8000-000000000012'
  AND consultorio_id = '01935a00-0000-7000-8000-000000000001'
  AND email = 'bodega@sonrisaintegral.ec'
  AND rol = 'ADMIN_BODEGA';

COMMIT;
