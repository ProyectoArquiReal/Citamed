-- Migración 0003: snapshot de stock comprometido por cita y auditoría de movimientos.
-- Permite liberar/consumir las cantidades reservadas aunque cambie la receta del servicio.
BEGIN;

CREATE TABLE cita_insumo_reservas (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    consultorio_id  UUID          NOT NULL,
    cita_id         UUID          NOT NULL,
    insumo_id       UUID          NOT NULL,
    cantidad        NUMERIC(12, 3) NOT NULL,
    estado          VARCHAR(12)   NOT NULL DEFAULT 'COMPROMETIDO',
    created_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_cita_insumo_reserva UNIQUE (consultorio_id, cita_id, insumo_id),
    CONSTRAINT fk_cita_insumo_reserva_cita
        FOREIGN KEY (consultorio_id, cita_id)
        REFERENCES citas (consultorio_id, id) ON DELETE RESTRICT,
    CONSTRAINT fk_cita_insumo_reserva_insumo
        FOREIGN KEY (consultorio_id, insumo_id)
        REFERENCES insumos (consultorio_id, id) ON DELETE RESTRICT,
    CONSTRAINT chk_cita_insumo_reserva_cantidad CHECK (cantidad > 0),
    CONSTRAINT chk_cita_insumo_reserva_estado
        CHECK (estado IN ('COMPROMETIDO', 'CONSUMIDO', 'LIBERADO'))
);

CREATE INDEX idx_cita_insumo_reservas_cita_estado
    ON cita_insumo_reservas (consultorio_id, cita_id, estado);

CREATE TRIGGER trg_cita_insumo_reservas_updated_at
    BEFORE UPDATE ON cita_insumo_reservas
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

CREATE TABLE movimientos_insumo (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    consultorio_id  UUID          NOT NULL,
    insumo_id       UUID          NOT NULL,
    cita_id         UUID,
    tipo            VARCHAR(12)   NOT NULL,
    cantidad        NUMERIC(12, 3) NOT NULL,
    motivo          VARCHAR(120),
    created_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_movimiento_insumo
        FOREIGN KEY (consultorio_id, insumo_id)
        REFERENCES insumos (consultorio_id, id) ON DELETE RESTRICT,
    CONSTRAINT fk_movimiento_cita
        FOREIGN KEY (consultorio_id, cita_id)
        REFERENCES citas (consultorio_id, id) ON DELETE RESTRICT,
    CONSTRAINT chk_movimiento_insumo_tipo
        CHECK (tipo IN ('REPOSICION', 'COMPROMISO', 'CONSUMO', 'LIBERACION')),
    CONSTRAINT chk_movimiento_insumo_cantidad CHECK (cantidad > 0),
    CONSTRAINT chk_movimiento_cita_requerida
        CHECK ((tipo = 'REPOSICION' AND cita_id IS NULL) OR
               (tipo <> 'REPOSICION' AND cita_id IS NOT NULL))
);

CREATE INDEX idx_movimientos_insumo_historial
    ON movimientos_insumo (consultorio_id, insumo_id, created_at DESC);

ALTER TABLE cita_insumo_reservas ENABLE ROW LEVEL SECURITY;
ALTER TABLE cita_insumo_reservas FORCE ROW LEVEL SECURITY;
CREATE POLICY rls_cita_insumo_reservas ON cita_insumo_reservas
    USING (consultorio_id = NULLIF(current_setting('app.current_consultorio_id', true), '')::uuid)
    WITH CHECK (consultorio_id = NULLIF(current_setting('app.current_consultorio_id', true), '')::uuid);

ALTER TABLE movimientos_insumo ENABLE ROW LEVEL SECURITY;
ALTER TABLE movimientos_insumo FORCE ROW LEVEL SECURITY;
CREATE POLICY rls_movimientos_insumo ON movimientos_insumo
    USING (consultorio_id = NULLIF(current_setting('app.current_consultorio_id', true), '')::uuid)
    WITH CHECK (consultorio_id = NULLIF(current_setting('app.current_consultorio_id', true), '')::uuid);

-- La migración también puede ejecutarse después de provisionar los roles en una BD existente.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'agenda_app') THEN
        EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON cita_insumo_reservas, movimientos_insumo TO agenda_app';
    END IF;
END
$$;

COMMIT;
