-- ============================================================================
-- SEED INICIAL v0.1.0 (Idempotente y compatible con RLS)
-- Contiene:
--   - 1 consultorio
--   - 4 usuarios de prueba (OWNER, ADMIN, RECEPCIONISTA y ADMIN_BODEGA)
--   - 4 especialistas con jornadas laborales diferentes
--   - 8 servicios con precios y duración
--   - Citas pasadas, de hoy y futuras con pacientes y estados variados
--   - 14 insumos odontológicos y recetas para procedimientos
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
-- 2. USUARIOS DE PRUEBA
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
),
(
    '01935a00-0000-7000-8000-000000000013',
    '01935a00-0000-7000-8000-000000000001',
    'administracion@sonrisaintegral.ec',
    '$argon2id$v=19$m=65536,t=3,p=4$CRN1Wk65z3RFSv1g4zJFYw$R6YY0Wq4OczmDHo8cE1vRiUtGqq7E69GPMFJ4F/Tdsg',
    'Gabriela Ruiz (Administración)',
    'ADMIN',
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
        'horarios:gestionar',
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
        'horarios:gestionar',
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
        'inventario:ver',
        'horarios:gestionar'
    ]::TEXT[]
END
WHERE cardinality(permisos) = 0;

-- El seed también debe actualizar la cuenta de recepción en volúmenes existentes
-- donde la migración de permisos ya había llenado la lista de permisos.
UPDATE usuarios
SET permisos = array_append(permisos, 'horarios:gestionar')
WHERE consultorio_id = '01935a00-0000-7000-8000-000000000001'
  AND rol::TEXT IN ('RECEPCIONISTA', 'OWNER', 'ADMIN')
  AND NOT (permisos @> ARRAY['horarios:gestionar']::TEXT[]);

-- Normaliza solo permisos de inventario de la cuenta demo en volúmenes
-- persistentes; identifica la cuenta por tenant, correo y rol, y conserva
-- estado, MFA, contraseña y permisos adicionales.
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

-- ----------------------------------------------------------------------------
-- 3. ESPECIALISTAS (4 registros con jornadas semanales distintas)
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
),
(
    '01935a00-0000-7000-8000-000000000023',
    '01935a00-0000-7000-8000-000000000001',
    NULL,
    'MSP-OD-12340',
    'Dra. Valentina Ruiz',
    'Ortodoncia',
    'Sillón 3',
    '{
        "dias": [1, 2, 3, 4, 5],
        "inicio": "09:00",
        "fin": "16:30"
    }'::jsonb,
    TRUE
),
(
    '01935a00-0000-7000-8000-000000000024',
    '01935a00-0000-7000-8000-000000000001',
    NULL,
    'MSP-OD-13621',
    'Dr. Diego Zambrano',
    'Periodoncia',
    'Sillón 4',
    '{
        "dias": [2, 4, 6],
        "inicio": "08:00",
        "fin": "13:00"
    }'::jsonb,
    TRUE
)
ON CONFLICT (consultorio_id, registro_profesional) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 4. SERVICIOS (8 registros con precios y duraciones variadas)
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
),
(
    '01935a00-0000-7000-8000-000000000035',
    '01935a00-0000-7000-8000-000000000001',
    'VAL-003',
    'Evaluación Periodontal',
    'Valoración de encías, medición periodontal y plan preventivo.',
    'VALORACION',
    40,
    30.00,
    FALSE,
    TRUE
),
(
    '01935a00-0000-7000-8000-000000000036',
    '01935a00-0000-7000-8000-000000000001',
    'PRO-003',
    'Limpieza Dental Profunda',
    'Profilaxis con ultrasonido y pulido dental.',
    'PROCEDIMIENTO',
    60,
    95.00,
    TRUE,
    TRUE
),
(
    '01935a00-0000-7000-8000-000000000037',
    '01935a00-0000-7000-8000-000000000001',
    'PRO-004',
    'Blanqueamiento Dental',
    'Blanqueamiento clínico con protección gingival y control de sensibilidad.',
    'PROCEDIMIENTO',
    90,
    180.00,
    TRUE,
    TRUE
),
(
    '01935a00-0000-7000-8000-000000000038',
    '01935a00-0000-7000-8000-000000000001',
    'PRO-005',
    'Control de Ortodoncia',
    'Revisión de aparatología y ajuste de controles ortodónticos.',
    'PROCEDIMIENTO',
    30,
    50.00,
    TRUE,
    TRUE
)
ON CONFLICT (consultorio_id, codigo) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 5. INSUMOS ODONTOLÓGICOS (14 registros con stock físico y mínimo iniciales)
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
),
(
    '01935a00-0000-7000-8000-000000000049',
    '01935a00-0000-7000-8000-000000000001',
    'OD-PROF-PASTA', 'Pasta profiláctica sabor menta', 'PREVENCION', 'G',
    500, 0, 80, FALSE, TRUE
),
(
    '01935a00-0000-7000-8000-000000000050',
    '01935a00-0000-7000-8000-000000000001',
    'OD-PROF-COPA', 'Copas de goma para profilaxis', 'PREVENCION', 'UNIDAD',
    400, 0, 80, FALSE, FALSE
),
(
    '01935a00-0000-7000-8000-000000000051',
    '01935a00-0000-7000-8000-000000000001',
    'OD-BLANQ-GEL', 'Gel blanqueador clínico', 'BLANQUEAMIENTO', 'ML',
    800, 0, 120, TRUE, TRUE
),
(
    '01935a00-0000-7000-8000-000000000052',
    '01935a00-0000-7000-8000-000000000001',
    'OD-BLANQ-BARRERA', 'Barrera gingival fotopolimerizable', 'BLANQUEAMIENTO', 'ML',
    250, 0, 40, TRUE, TRUE
),
(
    '01935a00-0000-7000-8000-000000000053',
    '01935a00-0000-7000-8000-000000000001',
    'OD-ORTO-ARCO', 'Arcos ortodónticos surtidos', 'ORTODONCIA', 'UNIDAD',
    120, 0, 20, TRUE, FALSE
),
(
    '01935a00-0000-7000-8000-000000000054',
    '01935a00-0000-7000-8000-000000000001',
    'OD-ORTO-ELASTICO', 'Elásticos intermaxilares', 'ORTODONCIA', 'PAQUETE',
    90, 0, 15, FALSE, FALSE
)
ON CONFLICT DO NOTHING;

-- ----------------------------------------------------------------------------
-- 6. RECETAS: 14 líneas para los servicios PROCEDIMIENTO (PRO-001 a PRO-005).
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
),
(
    '01935a00-0000-7000-8000-000000000001',
    '01935a00-0000-7000-8000-000000000036',
    '01935a00-0000-7000-8000-000000000049', 5, TRUE
),
(
    '01935a00-0000-7000-8000-000000000001',
    '01935a00-0000-7000-8000-000000000036',
    '01935a00-0000-7000-8000-000000000050', 2, TRUE
),
(
    '01935a00-0000-7000-8000-000000000001',
    '01935a00-0000-7000-8000-000000000037',
    '01935a00-0000-7000-8000-000000000051', 10, TRUE
),
(
    '01935a00-0000-7000-8000-000000000001',
    '01935a00-0000-7000-8000-000000000037',
    '01935a00-0000-7000-8000-000000000052', 3, TRUE
),
(
    '01935a00-0000-7000-8000-000000000001',
    '01935a00-0000-7000-8000-000000000038',
    '01935a00-0000-7000-8000-000000000053', 1, TRUE
),
(
    '01935a00-0000-7000-8000-000000000001',
    '01935a00-0000-7000-8000-000000000038',
    '01935a00-0000-7000-8000-000000000054', 1, TRUE
)
ON CONFLICT DO NOTHING;

-- ----------------------------------------------------------------------------
-- 7. CITAS DE DEMOSTRACIÓN: pacientes y estados a través del tiempo.
-- Las fechas se ajustan a la jornada de cada especialista y siguen siendo relativas.
-- Los códigos e identificadores estables hacen que la carga sea idempotente.
-- ----------------------------------------------------------------------------
WITH fechas_demo AS (
    SELECT
        (SELECT CURRENT_DATE - desplazamiento.dias
         FROM generate_series(1, 7) AS desplazamiento(dias)
         WHERE EXTRACT(ISODOW FROM CURRENT_DATE - desplazamiento.dias)::INTEGER BETWEEN 1 AND 5
         ORDER BY desplazamiento.dias
         LIMIT 1) AS pasado_lun_vie,
        (SELECT CURRENT_DATE - desplazamiento.dias
         FROM generate_series(1, 7) AS desplazamiento(dias)
         WHERE EXTRACT(ISODOW FROM CURRENT_DATE - desplazamiento.dias)::INTEGER BETWEEN 1 AND 6
         ORDER BY desplazamiento.dias
         LIMIT 1) AS pasado_lun_sab,
        (SELECT CURRENT_DATE + desplazamiento.dias
         FROM generate_series(0, 7) AS desplazamiento(dias)
         WHERE EXTRACT(ISODOW FROM CURRENT_DATE + desplazamiento.dias)::INTEGER BETWEEN 1 AND 5
         ORDER BY desplazamiento.dias
         LIMIT 1) AS actual_lun_vie,
        (SELECT CURRENT_DATE + desplazamiento.dias
         FROM generate_series(0, 7) AS desplazamiento(dias)
         WHERE EXTRACT(ISODOW FROM CURRENT_DATE + desplazamiento.dias)::INTEGER BETWEEN 1 AND 6
         ORDER BY desplazamiento.dias
         LIMIT 1) AS actual_lun_sab,
        -- Día hábil SIGUIENTE a actual_lun_vie (no a hoy): en sábado y domingo
        -- "actual" y "siguiente" caían el mismo lunes y las citas demo se solapaban
        -- (EXCLUDE ex_citas_sin_solapamiento -> el seed fallaba en fin de semana).
        (SELECT base.dia + desplazamiento.dias
         FROM (SELECT CURRENT_DATE + d.dias AS dia
               FROM generate_series(0, 7) AS d(dias)
               WHERE EXTRACT(ISODOW FROM CURRENT_DATE + d.dias)::INTEGER BETWEEN 1 AND 5
               ORDER BY d.dias
               LIMIT 1) AS base,
              generate_series(1, 7) AS desplazamiento(dias)
         WHERE EXTRACT(ISODOW FROM base.dia + desplazamiento.dias)::INTEGER BETWEEN 1 AND 5
         ORDER BY desplazamiento.dias
         LIMIT 1) AS siguiente_lun_vie,
        (SELECT CURRENT_DATE + desplazamiento.dias
         FROM generate_series(1, 7) AS desplazamiento(dias)
         WHERE EXTRACT(ISODOW FROM CURRENT_DATE + desplazamiento.dias)::INTEGER IN (2, 4, 6)
         ORDER BY desplazamiento.dias
         LIMIT 1) AS siguiente_mar_jue_sab
)
INSERT INTO citas (
    id,
    consultorio_id,
    codigo,
    especialista_id,
    servicio_id,
    creado_por,
    paciente_nombre,
    paciente_documento,
    paciente_telefono,
    paciente_email,
    fecha_inicio,
    fecha_fin,
    estado,
    notas
) VALUES
(
    '01935a00-0000-7000-8000-000000000061',
    '01935a00-0000-7000-8000-000000000001',
    'DEMO-CITA-001',
    '01935a00-0000-7000-8000-000000000021',
    '01935a00-0000-7000-8000-000000000031',
    '01935a00-0000-7000-8000-000000000011',
    'Lucía Andrade', '1712345678', '+593 98 111 2201', 'lucia.andrade@example.test',
    (((SELECT pasado_lun_vie FROM fechas_demo) + TIME '09:00') AT TIME ZONE 'America/Guayaquil'),
    (((SELECT pasado_lun_vie FROM fechas_demo) + TIME '09:30') AT TIME ZONE 'America/Guayaquil'),
    'COMPLETADA', 'Control general y plan preventivo.'
),
(
    '01935a00-0000-7000-8000-000000000062',
    '01935a00-0000-7000-8000-000000000001',
    'DEMO-CITA-002',
    '01935a00-0000-7000-8000-000000000022',
    '01935a00-0000-7000-8000-000000000033',
    '01935a00-0000-7000-8000-000000000011',
    'Javier Mena', '1723456789', '+593 99 222 3302', 'javier.mena@example.test',
    (((SELECT pasado_lun_sab FROM fechas_demo) + TIME '10:00') AT TIME ZONE 'America/Guayaquil'),
    (((SELECT pasado_lun_sab FROM fechas_demo) + TIME '11:00') AT TIME ZONE 'America/Guayaquil'),
    'COMPLETADA', 'Tratamiento de conducto finalizado.'
),
(
    '01935a00-0000-7000-8000-000000000063',
    '01935a00-0000-7000-8000-000000000001',
    'DEMO-CITA-003',
    '01935a00-0000-7000-8000-000000000023',
    '01935a00-0000-7000-8000-000000000038',
    '01935a00-0000-7000-8000-000000000011',
    'Sofía León', '1734567890', '+593 96 333 4403', 'sofia.leon@example.test',
    (((SELECT pasado_lun_vie FROM fechas_demo) + TIME '11:00') AT TIME ZONE 'America/Guayaquil'),
    (((SELECT pasado_lun_vie FROM fechas_demo) + TIME '11:30') AT TIME ZONE 'America/Guayaquil'),
    'CANCELADA', 'La paciente solicitó reprogramar.'
),
(
    '01935a00-0000-7000-8000-000000000064',
    '01935a00-0000-7000-8000-000000000001',
    'DEMO-CITA-004',
    '01935a00-0000-7000-8000-000000000021',
    '01935a00-0000-7000-8000-000000000032',
    '01935a00-0000-7000-8000-000000000011',
    'Mateo Castillo', '1745678901', '+593 97 444 5504', 'mateo.castillo@example.test',
    (((SELECT actual_lun_vie FROM fechas_demo) + TIME '08:30') AT TIME ZONE 'America/Guayaquil'),
    (((SELECT actual_lun_vie FROM fechas_demo) + TIME '09:00') AT TIME ZONE 'America/Guayaquil'),
    'RESERVADA', 'Paciente confirmó por teléfono.'
),
(
    '01935a00-0000-7000-8000-000000000065',
    '01935a00-0000-7000-8000-000000000001',
    'DEMO-CITA-005',
    '01935a00-0000-7000-8000-000000000021',
    '01935a00-0000-7000-8000-000000000035',
    '01935a00-0000-7000-8000-000000000011',
    'Isabel Ponce', '1756789012', '+593 98 555 6605', 'isabel.ponce@example.test',
    (((SELECT actual_lun_vie FROM fechas_demo) + TIME '09:30') AT TIME ZONE 'America/Guayaquil'),
    (((SELECT actual_lun_vie FROM fechas_demo) + TIME '10:10') AT TIME ZONE 'America/Guayaquil'),
    'EN_ATENCION', 'Evaluación periodontal en curso.'
),
(
    '01935a00-0000-7000-8000-000000000066',
    '01935a00-0000-7000-8000-000000000001',
    'DEMO-CITA-006',
    '01935a00-0000-7000-8000-000000000022',
    '01935a00-0000-7000-8000-000000000031',
    '01935a00-0000-7000-8000-000000000011',
    'Emilia Viteri', '1767890123', '+593 99 666 7706', 'emilia.viteri@example.test',
    (((SELECT actual_lun_sab FROM fechas_demo) + TIME '09:00') AT TIME ZONE 'America/Guayaquil'),
    (((SELECT actual_lun_sab FROM fechas_demo) + TIME '09:30') AT TIME ZONE 'America/Guayaquil'),
    'PENDIENTE_CONFIRMACION', 'Pendiente de confirmación por mensaje.'
),
(
    '01935a00-0000-7000-8000-000000000067',
    '01935a00-0000-7000-8000-000000000001',
    'DEMO-CITA-007',
    '01935a00-0000-7000-8000-000000000022',
    '01935a00-0000-7000-8000-000000000034',
    '01935a00-0000-7000-8000-000000000011',
    'Nicolás Salazar', '1778901234', '+593 96 777 8807', 'nicolas.salazar@example.test',
    (((SELECT actual_lun_sab FROM fechas_demo) + TIME '10:00') AT TIME ZONE 'America/Guayaquil'),
    (((SELECT actual_lun_sab FROM fechas_demo) + TIME '10:45') AT TIME ZONE 'America/Guayaquil'),
    'REQUIERE_REPOSICION', 'Esperando reposición de resina.'
),
(
    '01935a00-0000-7000-8000-000000000068',
    '01935a00-0000-7000-8000-000000000001',
    'DEMO-CITA-008',
    '01935a00-0000-7000-8000-000000000023',
    '01935a00-0000-7000-8000-000000000035',
    '01935a00-0000-7000-8000-000000000011',
    'Renata Cárdenas', '1789012345', '+593 97 888 9908', 'renata.cardenas@example.test',
    ((CASE WHEN EXTRACT(ISODOW FROM CURRENT_DATE)::INTEGER = 7
            THEN CURRENT_DATE
            ELSE (SELECT actual_lun_vie FROM fechas_demo)
       END + CASE WHEN EXTRACT(ISODOW FROM CURRENT_DATE)::INTEGER = 7
                  THEN TIME '10:00'
                  ELSE TIME '13:00'
             END) AT TIME ZONE 'America/Guayaquil'),
    ((CASE WHEN EXTRACT(ISODOW FROM CURRENT_DATE)::INTEGER = 7
            THEN CURRENT_DATE
            ELSE (SELECT actual_lun_vie FROM fechas_demo)
       END + CASE WHEN EXTRACT(ISODOW FROM CURRENT_DATE)::INTEGER = 7
                  THEN TIME '10:40'
                  ELSE TIME '13:40'
             END) AT TIME ZONE 'America/Guayaquil'),
    CASE WHEN EXTRACT(ISODOW FROM CURRENT_DATE)::INTEGER = 7
         THEN 'CANCELADA'::estado_cita
         ELSE 'RESERVADA'::estado_cita
    END,
    'Evaluación antes de iniciar ortodoncia.'
),
(
    '01935a00-0000-7000-8000-000000000069',
    '01935a00-0000-7000-8000-000000000001',
    'DEMO-CITA-009',
    '01935a00-0000-7000-8000-000000000021',
    '01935a00-0000-7000-8000-000000000031',
    '01935a00-0000-7000-8000-000000000011',
    'Paula Herrera', '1790123456', '+593 98 999 1009', 'paula.herrera@example.test',
    (((SELECT siguiente_lun_vie FROM fechas_demo) + TIME '10:00') AT TIME ZONE 'America/Guayaquil'),
    (((SELECT siguiente_lun_vie FROM fechas_demo) + TIME '10:30') AT TIME ZONE 'America/Guayaquil'),
    'RESERVADA', 'Primera valoración.'
),
(
    '01935a00-0000-7000-8000-000000000070',
    '01935a00-0000-7000-8000-000000000001',
    'DEMO-CITA-010',
    '01935a00-0000-7000-8000-000000000022',
    '01935a00-0000-7000-8000-000000000036',
    '01935a00-0000-7000-8000-000000000011',
    'Tomás Benítez', '1701234567', '+593 99 101 2010', 'tomas.benitez@example.test',
    (((SELECT siguiente_lun_vie FROM fechas_demo) + TIME '14:00') AT TIME ZONE 'America/Guayaquil'),
    (((SELECT siguiente_lun_vie FROM fechas_demo) + TIME '15:00') AT TIME ZONE 'America/Guayaquil'),
    'PENDIENTE_CONFIRMACION', 'Solicitó recordatorio un día antes.'
),
(
    '01935a00-0000-7000-8000-000000000071',
    '01935a00-0000-7000-8000-000000000001',
    'DEMO-CITA-011',
    '01935a00-0000-7000-8000-000000000023',
    '01935a00-0000-7000-8000-000000000037',
    '01935a00-0000-7000-8000-000000000011',
    'Victoria Acosta', '1711122233', '+593 96 202 3011', 'victoria.acosta@example.test',
    (((SELECT siguiente_lun_vie FROM fechas_demo) + TIME '12:00') AT TIME ZONE 'America/Guayaquil'),
    (((SELECT siguiente_lun_vie FROM fechas_demo) + TIME '13:30') AT TIME ZONE 'America/Guayaquil'),
    'RESERVADA', 'Blanqueamiento con control de sensibilidad.'
),
(
    '01935a00-0000-7000-8000-000000000072',
    '01935a00-0000-7000-8000-000000000001',
    'DEMO-CITA-012',
    '01935a00-0000-7000-8000-000000000024',
    '01935a00-0000-7000-8000-000000000038',
    '01935a00-0000-7000-8000-000000000011',
    'Sebastián Molina', '1722233344', '+593 97 303 4012', 'sebastian.molina@example.test',
    (((SELECT siguiente_mar_jue_sab FROM fechas_demo) + TIME '09:00') AT TIME ZONE 'America/Guayaquil'),
    (((SELECT siguiente_mar_jue_sab FROM fechas_demo) + TIME '09:30') AT TIME ZONE 'America/Guayaquil'),
    'RESERVADA', 'Control de aparatología.'
)
ON CONFLICT (id) DO NOTHING;

-- Snapshots de recetas para citas demo: una atención completada ya consumió los
-- insumos y tres procedimientos futuros conservan sus cantidades comprometidas.
-- Los CTE ajustan saldos solo cuando insertan una reserva nueva, por lo que
-- volver a ejecutar el seed no duplica movimientos ni cambia el stock de nuevo.
WITH reservas_consumidas AS (
    INSERT INTO cita_insumo_reservas (
        consultorio_id, cita_id, insumo_id, cantidad, estado
    ) VALUES
    ('01935a00-0000-7000-8000-000000000001', '01935a00-0000-7000-8000-000000000062', '01935a00-0000-7000-8000-000000000041', 1, 'CONSUMIDO'),
    ('01935a00-0000-7000-8000-000000000001', '01935a00-0000-7000-8000-000000000062', '01935a00-0000-7000-8000-000000000042', 8, 'CONSUMIDO'),
    ('01935a00-0000-7000-8000-000000000001', '01935a00-0000-7000-8000-000000000062', '01935a00-0000-7000-8000-000000000043', 3, 'CONSUMIDO'),
    ('01935a00-0000-7000-8000-000000000001', '01935a00-0000-7000-8000-000000000062', '01935a00-0000-7000-8000-000000000044', 0.3, 'CONSUMIDO')
    ON CONFLICT (consultorio_id, cita_id, insumo_id) DO NOTHING
    RETURNING insumo_id, cantidad, cita_id
), movimientos_consumidos AS (
    INSERT INTO movimientos_insumo (
        consultorio_id, insumo_id, cita_id, tipo, cantidad, motivo
    )
    SELECT
        '01935a00-0000-7000-8000-000000000001',
        insumo_id,
        cita_id,
        'CONSUMO',
        cantidad,
        'Consumo de cita demo completada'
    FROM reservas_consumidas
    RETURNING insumo_id
)
UPDATE insumos AS insumo
SET stock_fisico = insumo.stock_fisico - reserva.cantidad
FROM reservas_consumidas AS reserva
WHERE insumo.id = reserva.insumo_id;

WITH reservas_comprometidas AS (
    INSERT INTO cita_insumo_reservas (
        consultorio_id, cita_id, insumo_id, cantidad, estado
    ) VALUES
    ('01935a00-0000-7000-8000-000000000001', '01935a00-0000-7000-8000-000000000070', '01935a00-0000-7000-8000-000000000049', 5, 'COMPROMETIDO'),
    ('01935a00-0000-7000-8000-000000000001', '01935a00-0000-7000-8000-000000000070', '01935a00-0000-7000-8000-000000000050', 2, 'COMPROMETIDO'),
    ('01935a00-0000-7000-8000-000000000001', '01935a00-0000-7000-8000-000000000071', '01935a00-0000-7000-8000-000000000051', 10, 'COMPROMETIDO'),
    ('01935a00-0000-7000-8000-000000000001', '01935a00-0000-7000-8000-000000000071', '01935a00-0000-7000-8000-000000000052', 3, 'COMPROMETIDO'),
    ('01935a00-0000-7000-8000-000000000001', '01935a00-0000-7000-8000-000000000072', '01935a00-0000-7000-8000-000000000053', 1, 'COMPROMETIDO'),
    ('01935a00-0000-7000-8000-000000000001', '01935a00-0000-7000-8000-000000000072', '01935a00-0000-7000-8000-000000000054', 1, 'COMPROMETIDO')
    ON CONFLICT (consultorio_id, cita_id, insumo_id) DO NOTHING
    RETURNING insumo_id, cantidad, cita_id
), movimientos_comprometidos AS (
    INSERT INTO movimientos_insumo (
        consultorio_id, insumo_id, cita_id, tipo, cantidad, motivo
    )
    SELECT
        '01935a00-0000-7000-8000-000000000001',
        insumo_id,
        cita_id,
        'COMPROMISO',
        cantidad,
        'Reserva de insumos para cita demo'
    FROM reservas_comprometidas
    RETURNING insumo_id
)
UPDATE insumos AS insumo
SET stock_comprometido = insumo.stock_comprometido + reserva.cantidad
FROM reservas_comprometidas AS reserva
WHERE insumo.id = reserva.insumo_id;

COMMIT;
