-- Persistencia de adjuntos en MinIO: PostgreSQL conserva únicamente la clave del objeto.
-- Búsqueda full-text en español como fallback documentado para Elasticsearch.
BEGIN;

ALTER TABLE citas
    ADD COLUMN IF NOT EXISTS adjunto_objeto_key VARCHAR(512);

CREATE INDEX IF NOT EXISTS idx_citas_codigo_lower
    ON citas (LOWER(codigo));

CREATE INDEX IF NOT EXISTS idx_citas_busqueda_fts
    ON citas USING GIN (
        to_tsvector(
            'spanish',
            COALESCE(paciente_nombre, '') || ' ' ||
            COALESCE(paciente_documento, '') || ' ' ||
            COALESCE(paciente_telefono, '') || ' ' ||
            COALESCE(paciente_email, '') || ' ' ||
            COALESCE(notas, '')
        )
    );

COMMIT;
