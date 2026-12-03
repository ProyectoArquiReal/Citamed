-- ============================================================================
-- SEED INICIAL v0.1.0 (Idempotente y compatible con RLS)
-- Contiene:
--   - 1 consultorio
--   - 2 usuarios de prueba (RECEPCIONISTA y ADMIN_BODEGA)
--   - 2 especialistas
--   - 4 servicios (2 VALORACION + 2 PROCEDIMIENTO)
--   - 8 insumos odontológicos y 8 líneas de receta para procedimientos
-- ============================================================================

BEGIN;

-- Contexto de sesión multi-tenant requerido por FORCE ROW LEVEL SECURITY
SELECT set_config(
    'app.current_consultorio_id',
    '01935a00-0000-7000-8000-000000000001',
    true
);

-- ----------------------------------------------------------------------------
-- 1. CONSULTORIO (1 registro)
-- ----------------------------------------------------------------------------
INSERT INTO consultorio_config (
    id,
    nombre_comercial,
    ruc_identificacion,
    especialidad_principal,
    zona_horaria,
    telefono_contacto,
    email_contacto,
    direccion,
    ttl_prereserva_minutos,
    permite_lista_reposicion,
    horario_atencion
) VALUES (
    '01935a00-0000-7000-8000-000000000001',
    'Clínica Dental Sonrisa Integral',
    '1790012345001',
    'ODONTOLOGIA',
    'America/Guayaquil',
    '+593 99 123 4567',
    'contacto@sonrisaintegral.ec',
    'Av. Amazonas N34-120 y República, Quito',
    30,
    TRUE,
    '{
        "lunes_a_viernes": {"inicio": "08:30", "fin": "18:30"},
        "sabado": {"inicio": "09:00", "fin": "13:00"}
    }'::jsonb
)
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 2. USUARIOS DE PRUEBA (2 registros: Recepcionista y Admin Bodega)
-- Credenciales locales de demostración: ClinicaDemo2026!
-- Estos hashes permiten probar POST /api/auth/login. Reemplazarlos antes de staging.
-- ----------------------------------------------------------------------------
INSERT INTO usuarios (
    id,
    consultorio_id,
    email,
    password_hash,
    nombre_completo,
    rol,
    mfa_habilitado,
    activo
) VALUES
(
    '01935a00-0000-7000-8000-000000000011',
    '01935a00-0000-7000-8000-000000000001',
    'recepcion@sonrisaintegral.ec',
    '$argon2id$v=19$m=65536,t=3,p=4$CRN1Wk65z3RFSv1g4zJFYw$R6YY0Wq4OczmDHo8cE1vRiUtGqq7E69GPMFJ4F/Tdsg',
    'Valeria Cevallos (Recepción)',
    'RECEPCIONISTA',
    FALSE,
    TRUE
),
(
    '01935a00-0000-7000-8000-000000000012',
    '01935a00-0000-7000-8000-000000000001',
    'bodega@sonrisaintegral.ec',
    '$argon2id$v=19$m=65536,t=3,p=4$qSl+C+D9UEXtTrg8XGOQAA$TIE59KfewRJHbyEOMCMdYmxQzQVmi+HNqs/9QqyR9jk',
    'Andrés Mendoza (Admin Bodega)',
    'ADMIN_BODEGA',
    FALSE,
    TRUE
),
(
    '01935a00-0000-7000-8000-000000000010',
    '01935a00-0000-7000-8000-000000000001',
    'admin@sonrisaintegral.ec',
    '$argon2id$v=19$m=65536,t=3,p=4$CRN1Wk65z3RFSv1g4zJFYw$R6YY0Wq4OczmDHo8cE1vRiUtGqq7E69GPMFJ4F/Tdsg',
    'Dirección Clínica (Propietario)',
    'OWNER',
    FALSE,
    TRUE
)
ON CONFLICT (consultorio_id, email) DO NOTHING;

-- Garantiza permisos iniciales para los usuarios sembrados en arranques limpios
-- (donde 0006_gestion_clinica_permisos.sql se ejecuta antes que seed.sql).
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

-- ----------------------------------------------------------------------------
-- 3. ESPECIALISTAS (2 registros)
-- ----------------------------------------------------------------------------
INSERT INTO especialistas (
    id,
    consultorio_id,
    usuario_id,
    registro_profesional,
    nombre_completo,
    especialidad,
    sillon_o_cabina,
    horario_laboral,
    activo
) VALUES
(
    '01935a00-0000-7000-8000-000000000021',
    '01935a00-0000-7000-8000-000000000001',
    NULL,
    'MSP-OD-10482',
    'Dra. Camila Morales',
    'Endodoncia y Rehabilitación Oral',
    'Sillón 1',
    '{
        "dias": [1, 2, 3, 4, 5],
        "inicio": "08:30",
        "fin": "17:30"
    }'::jsonb,
    TRUE
),
(
    '01935a00-0000-7000-8000-000000000022',
    '01935a00-0000-7000-8000-000000000001',
    NULL,
    'MSP-OD-11935',
    'Dr. Mateo Paredes',
    'Odontología General e Implantología',
    'Sillón 2',
    '{
        "dias": [1, 2, 3, 4, 5, 6],
        "inicio": "09:00",
        "fin": "18:30"
    }'::jsonb,
    TRUE
)
ON CONFLICT (consultorio_id, registro_profesional) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 4. SERVICIOS (4 registros: 2 VALORACION y 2 PROCEDIMIENTO)
-- ----------------------------------------------------------------------------
INSERT INTO servicios (
    id,
    consultorio_id,
    codigo,
    nombre,
    descripcion,
    tipo,
    duracion_minutos,
    precio_base,
    requiere_insumos,
    activo
) VALUES
(
    '01935a00-0000-7000-8000-000000000031',
    '01935a00-0000-7000-8000-000000000001',
    'VAL-001',
    'Valoración Odontológica Integral',
    'Diagnóstico clínico general, odontograma inicial y plan de tratamiento.',
    'VALORACION',
    30,
    25.00,
    FALSE,
    TRUE
),
(
    '01935a00-0000-7000-8000-000000000032',
    '01935a00-0000-7000-8000-000000000001',
    'VAL-002',
    'Valoración Especializada de Endodoncia',
    'Evaluación de sensibilidad pulpar y revisión radiográfica previa a procedimiento.',
    'VALORACION',
    30,
    35.00,
    FALSE,
    TRUE
),
(
    '01935a00-0000-7000-8000-000000000033',
    '01935a00-0000-7000-8000-000000000001',
    'PRO-001',
    'Endodoncia Unirradicular',
    'Tratamiento de conducto en pieza de una raíz con obturación definitiva.',
    'PROCEDIMIENTO',
    60,
    180.00,
    TRUE,
    TRUE
),
(
    '01935a00-0000-7000-8000-000000000034',
    '01935a00-0000-7000-8000-000000000001',
    'PRO-002',
    'Restauración con Resina Compuesta',
    'Eliminación de caries y reconstrucción estética con resina fotopolimerizable.',
    'PROCEDIMIENTO',
    45,
    65.00,
    TRUE,
    TRUE
)
ON CONFLICT (consultorio_id, codigo) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 5. INSUMOS ODONTOLÓGICOS (stock físico inicial sin reservas)
-- GUC de consultorio establecido al inicio de esta transacción para FORCE RLS.
-- ON CONFLICT sin objetivo cubre tanto la PK como la clave única por consultorio.
-- ----------------------------------------------------------------------------
INSERT INTO insumos (
    id, consultorio_id, sku, nombre, categoria, unidad_medida,
    stock_fisico, stock_comprometido, stock_minimo, es_critico,
    controla_vencimiento
) VALUES
(
    '01935a00-0000-7000-8000-000000000041',
    '01935a00-0000-7000-8000-000000000001',
    'OD-ENDO-LIMA', 'Limas endodónticas surtidas', 'ENDODONCIA', 'KIT',
    120, 0, 20, TRUE, FALSE
),
(
    '01935a00-0000-7000-8000-000000000042',
    '01935a00-0000-7000-8000-000000000001',
    'OD-ENDO-HIPO', 'Hipoclorito de sodio 2.5%', 'ENDODONCIA', 'ML',
    2400, 0, 400, TRUE, TRUE
),
(
    '01935a00-0000-7000-8000-000000000043',
    '01935a00-0000-7000-8000-000000000001',
    'OD-ENDO-GUTTA', 'Puntas de gutapercha surtidas', 'ENDODONCIA', 'UNIDAD',
    900, 0, 150, TRUE, FALSE
),
(
    '01935a00-0000-7000-8000-000000000044',
    '01935a00-0000-7000-8000-000000000001',
    'OD-ENDO-SELLADOR', 'Sellador endodóntico', 'ENDODONCIA', 'G',
    180, 0, 30, TRUE, TRUE
),
(
    '01935a00-0000-7000-8000-000000000045',
    '01935a00-0000-7000-8000-000000000001',
    'OD-REST-RESINA', 'Resina compuesta fotopolimerizable', 'RESTAURACION', 'G',
    240, 0, 40, TRUE, TRUE
),
(
    '01935a00-0000-7000-8000-000000000046',
    '01935a00-0000-7000-8000-000000000001',
    'OD-REST-GRABADOR', 'Gel grabador de ácido fosfórico 37%', 'RESTAURACION', 'ML',
    600, 0, 100, TRUE, TRUE
),
(
    '01935a00-0000-7000-8000-000000000047',
    '01935a00-0000-7000-8000-000000000001',
    'OD-REST-ADHESIVO', 'Adhesivo dental universal', 'RESTAURACION', 'ML',
    360, 0, 60, TRUE, TRUE
),
(
    '01935a00-0000-7000-8000-000000000048',
    '01935a00-0000-7000-8000-000000000001',
    'OD-REST-MICROBRUSH', 'Microaplicadores desechables', 'RESTAURACION', 'UNIDAD',
    1200, 0, 200, FALSE, FALSE
)
ON CONFLICT DO NOTHING;

-- ----------------------------------------------------------------------------
-- 6. RECETAS: únicamente para los servicios PROCEDIMIENTO (PRO-001 / PRO-002).
-- Las valoraciones VAL-001 y VAL-002 intencionalmente no llevan receta.
-- ----------------------------------------------------------------------------
INSERT INTO receta_items (
    consultorio_id, servicio_id, insumo_id, cantidad_requerida, es_obligatorio
) VALUES
(
    '01935a00-0000-7000-8000-000000000001',
    '01935a00-0000-7000-8000-000000000033',
    '01935a00-0000-7000-8000-000000000041', 1, TRUE
),
(
    '01935a00-0000-7000-8000-000000000001',
    '01935a00-0000-7000-8000-000000000033',
    '01935a00-0000-7000-8000-000000000042', 8, TRUE
),
(
    '01935a00-0000-7000-8000-000000000001',
    '01935a00-0000-7000-8000-000000000033',
    '01935a00-0000-7000-8000-000000000043', 3, TRUE
),
(
    '01935a00-0000-7000-8000-000000000001',
    '01935a00-0000-7000-8000-000000000033',
    '01935a00-0000-7000-8000-000000000044', 0.3, TRUE
),
(
    '01935a00-0000-7000-8000-000000000001',
    '01935a00-0000-7000-8000-000000000034',
    '01935a00-0000-7000-8000-000000000045', 0.5, TRUE
),
(
    '01935a00-0000-7000-8000-000000000001',
    '01935a00-0000-7000-8000-000000000034',
    '01935a00-0000-7000-8000-000000000046', 0.2, TRUE
),
(
    '01935a00-0000-7000-8000-000000000001',
    '01935a00-0000-7000-8000-000000000034',
    '01935a00-0000-7000-8000-000000000047', 0.1, TRUE
),
(
    '01935a00-0000-7000-8000-000000000001',
    '01935a00-0000-7000-8000-000000000034',
    '01935a00-0000-7000-8000-000000000048', 2, TRUE
)
ON CONFLICT DO NOTHING;

COMMIT;
