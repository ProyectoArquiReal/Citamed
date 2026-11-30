#!/usr/bin/env bash
# ==============================================================================
# Monitoreo de Disponibilidad y Registro de SLA — Citamed (Tema Grupo 1)
# ==============================================================================
# ¿Qué hace este script?
#   Ejecuta verificaciones de salud contra el Frontend, el API (/api/health) y
#   los contenedores internos (PostgreSQL, Redis, MinIO), midiendo latencia en ms
#   y registrando cada evento en `sla-monitor.log` (CSV) para auditar uptime y
#   tiempo de interrupción (downtime).
#
# Uso manual o vía cron cada 5 minutos en el Droplet:
#   APP_URL=https://citamed.tudominio.tech bash scripts/healthcheck-sla.sh
# ==============================================================================

set -euo pipefail

APP_URL="${APP_URL:-http://localhost}"
LOG_FILE="${LOG_FILE:-./sla-monitor.log}"
TIMESTAMP="$(date -u +"%Y-%m-%dT%H:%M:%SZ")"

# Inicializa cabecera CSV si el archivo no existe
if [ ! -f "$LOG_FILE" ]; then
  echo "timestamp_utc,endpoint,http_code,latency_ms,status" > "$LOG_FILE"
fi

check_http() {
  local name="$1"
  local url="$2"
  local result
  result="$(curl -sS -o /dev/null -w "%{http_code},%{time_total}" --max-time 8 "$url" || echo "000,0")"
  local code="${result%,*}"
  local secs="${result#*,}"
  local ms
  ms="$(awk -v s="$secs" 'BEGIN { printf "%.0f", s * 1000 }')"

  if [ "$code" = "200" ]; then
    echo "$TIMESTAMP,$name,$code,$ms,UP" >> "$LOG_FILE"
    echo "[UP]   $name ($url) -> HTTP $code en ${ms}ms"
  else
    echo "$TIMESTAMP,$name,$code,$ms,DOWN" >> "$LOG_FILE"
    echo "[DOWN] $name ($url) -> HTTP $code (${ms}ms) — ¡Alerta de interrupción!" >&2
    return 1
  fi
}

FAILURES=0
check_http "web_root" "${APP_URL}/" || FAILURES=$((FAILURES + 1))
check_http "api_health" "${APP_URL}/api/health" || FAILURES=$((FAILURES + 1))

# Si corre en el servidor con Docker y .env.prod, muestra también estado de contenedores
if command -v docker >/dev/null 2>&1 && [ -f "infra/docker/docker-compose.prod.yml" ] && [ -f "infra/docker/.env.prod" ]; then
  echo ">>> Estado de contenedores locales:"
  docker compose \
    -f infra/docker/docker-compose.prod.yml \
    --env-file infra/docker/.env.prod \
    ps --format "table {{.Name}}\t{{.Status}}"
fi

exit "$FAILURES"
