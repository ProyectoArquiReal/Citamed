#!/usr/bin/env bash
# ==============================================================================
# Inicialización de Migraciones y Roles PostgreSQL (RLS Multi-Tenant)
# ==============================================================================
# Montado en /docker-entrypoint-initdb.d/99_init_roles.sh (volumen vacío).
# 1) Ejecuta en orden alfabético las migraciones SQL montadas en /migrations.
# 2) Crea los roles de mínimo privilegio `agenda_app` y `agenda_auth` leyendo
#    APP_DB_PASSWORD y AUTH_DB_PASSWORD vía set_config/current_setting (seguro
#    dentro de bloques DO $$ ... $$ donde psql no expande :'var').
# ==============================================================================

set -euo pipefail

if [ -d /migrations ]; then
  for f in /migrations/*.sql; do
    [ -e "$f" ] || continue
    echo ">>> Aplicando migración inicial: $f"
    psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -f "$f"
  done
fi

if [ -d /seeds ]; then
  for f in /seeds/*.sql; do
    [ -e "$f" ] || continue
    echo ">>> Aplicando seed inicial idempotente: $f"
    psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -f "$f"
  done
fi

psql -v ON_ERROR_STOP=1 \
  --username "$POSTGRES_USER" \
  --dbname "$POSTGRES_DB" \
  -v app_pass="$APP_DB_PASSWORD" \
  -v auth_pass="$AUTH_DB_PASSWORD" <<'EOSQL'
SELECT set_config('app.init_app_pass', :'app_pass', false);
SELECT set_config('app.init_auth_pass', :'auth_pass', false);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'agenda_app') THEN
    EXECUTE format('CREATE ROLE agenda_app LOGIN NOINHERIT NOBYPASSRLS PASSWORD %L', current_setting('app.init_app_pass'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'agenda_auth') THEN
    EXECUTE format('CREATE ROLE agenda_auth LOGIN NOINHERIT NOBYPASSRLS PASSWORD %L', current_setting('app.init_auth_pass'));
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
