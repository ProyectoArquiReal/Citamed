#!/usr/bin/env bash
# ==============================================================================
# Provisión de Roles PostgreSQL de Mínimo Privilegio (RLS Multi-Tenant)
# ==============================================================================
# Se ejecuta automáticamente al inicializar un volumen vacío de PostgreSQL
# (montado en /docker-entrypoint-initdb.d/99_init_roles.sh).
# Lee las contraseñas desde APP_DB_PASSWORD y AUTH_DB_PASSWORD (sin hardcodear).
# ==============================================================================

set -euo pipefail

psql -v ON_ERROR_STOP=1 \
  --username "$POSTGRES_USER" \
  --dbname "$POSTGRES_DB" \
  -v app_pass="$APP_DB_PASSWORD" \
  -v auth_pass="$AUTH_DB_PASSWORD" <<'EOSQL'
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'agenda_app') THEN
    EXECUTE format('CREATE ROLE agenda_app LOGIN NOINHERIT NOBYPASSRLS PASSWORD %L', :'app_pass');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'agenda_auth') THEN
    EXECUTE format('CREATE ROLE agenda_auth LOGIN NOINHERIT NOBYPASSRLS PASSWORD %L', :'auth_pass');
  END IF;
END
$$;

GRANT CONNECT ON DATABASE :"DBNAME" TO agenda_app, agenda_auth;
GRANT USAGE ON SCHEMA public TO agenda_app, agenda_auth;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO agenda_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO agenda_app;

-- agenda_auth: acceso mínimo estrictamente a columnas de lookup de login
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'usuarios') THEN
    GRANT SELECT (id, consultorio_id, email, password_hash, nombre_completo, rol, mfa_habilitado, activo)
      ON public.usuarios TO agenda_auth;
  END IF;
END
$$;
EOSQL
