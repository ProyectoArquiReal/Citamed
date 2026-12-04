-- ============================================================================
-- Fixture E2E (ACM-26): deja UNA sola unidad de un insumo de prueba y una receta
-- que la consume completa, para el flujo crítico de Bloqueo Preventivo.
-- Idempotente: se puede ejecutar antes de cada corrida.
--
--   docker compose exec -T postgres psql -U <usuario> -d <bd> < frontend/e2e/fixtures/ultima-unidad.sql
-- ============================================================================
BEGIN;

-- Contexto multi-tenant requerido por FORCE ROW LEVEL SECURITY (consultorio del seed).
SELECT set_config('app.current_consultorio_id', '01935a00-0000-7000-8000-000000000001', true);

-- Limpieza de corridas anteriores: devuelve lo comprometido y cancela los turnos E2E que quedaron reservados.
UPDATE insumos i
SET stock_comprometido = i.stock_comprometido - pendiente.cantidad
FROM (
    SELECT r.insumo_id, SUM(r.cantidad) AS cantidad
    FROM cita_insumo_reservas r
    JOIN citas c ON c.id = r.cita_id
    WHERE c.paciente_nombre LIKE 'E2E %' AND c.estado = 'RESERVADA' AND r.estado = 'COMPROMETIDO'
    GROUP BY r.insumo_id
) pendiente
WHERE i.id = pendiente.insumo_id;

UPDATE cita_insumo_reservas r SET estado = 'LIBERADO'
FROM citas c
WHERE c.id = r.cita_id AND c.paciente_nombre LIKE 'E2E %'
  AND c.estado = 'RESERVADA' AND r.estado = 'COMPROMETIDO';

UPDATE citas SET estado = 'CANCELADA', motivo_cancelacion = 'Limpieza fixture E2E'
WHERE paciente_nombre LIKE 'E2E %' AND estado = 'RESERVADA';

-- Insumo de prueba: Stock Físico = 1, Comprometido = 0 → Disponible Real = 1 (la última unidad).
INSERT INTO insumos (id, consultorio_id, sku, nombre, unidad_medida, stock_fisico, stock_comprometido, stock_minimo)
VALUES ('01935a00-0000-7000-8000-0000000000e2', '01935a00-0000-7000-8000-000000000001',
        'E2E-ULTIMA-UNIDAD', 'E2E Kit de endodoncia (última unidad)', 'KIT', 1, 0, 1)
ON CONFLICT (id) DO UPDATE SET stock_fisico = 1, stock_comprometido = 0, stock_minimo = 1, activo = TRUE;

-- Receta: "Endodoncia Unirradicular" (PROCEDIMIENTO del seed) consume exactamente 1 unidad.
INSERT INTO receta_items (consultorio_id, servicio_id, insumo_id, cantidad_requerida)
VALUES ('01935a00-0000-7000-8000-000000000001', '01935a00-0000-7000-8000-000000000033',
        '01935a00-0000-7000-8000-0000000000e2', 1)
ON CONFLICT (consultorio_id, servicio_id, insumo_id) DO UPDATE SET cantidad_requerida = 1;

COMMIT;
