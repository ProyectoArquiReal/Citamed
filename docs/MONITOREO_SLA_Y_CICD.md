# Monitoreo, Disponibilidad (SLA), Minutos CI/CD y GitHub Education — Citamed

> Documento de soporte para las diapositivas de **Canva (Grupos 1 y 2)** y verificación de los tickets `ACM-30` y `ACM-31`.

---

## 1. Disponibilidad y SLA (Grupo 1)

### Niveles de Disponibilidad de Referencia
| SLA Objetivo | Downtime máximo / mes | Downtime máximo / año | Aplicación en Citamed |
| :--- | :--- | :--- | :--- |
| **99.0%** | 7 h 18 min | 3.65 días | Entorno académico / desarrollo |
| **99.5%** | 3 h 39 min | 1.83 días | Piloto consultorio pequeño |
| **99.9%** *(Meta SaaS)* | 43 min 49 s | 8 h 46 min | Producción Micro-SaaS recepción clínica |

### Flujo de Monitoreo, Detección y Recuperación
1. **Monitoreo continuo:**
   - **Interno:** `HEALTHCHECK` en Docker (`api` verifica `/api/health` incluyendo conexión a PostgreSQL; `web` verifica `/health`; `postgres` verifica `pg_isready`; `redis` verifica `PING`; `minio` verifica `/minio/health/live`).
   - **Externo:** UptimeRobot + `scripts/healthcheck-sla.sh` (ejecutable por `cron` cada 5 min) consultando `https://<dominio>/api/health`.
2. **Detección de falla:** si 3 intentos consecutivos fallan o el endpoint devuelve HTTP `503` (BD desconectada) / timeout, el contenedor pasa a estado `unhealthy` y se dispara alerta.
3. **Recuperación automática:**
   - Docker reinicia el servicio caído mediante `restart: unless-stopped`.
   - Swap de 2 GB configurado en el Droplet (`scripts/bootstrap-droplet.sh`) previene caídas por picos de memoria (OOM).
   - Volúmenes Docker nombrados (`citamed_pgdata`, `citamed_redis`, `citamed_minio`) preservan datos tras reinicios.
4. **Registro de tiempo de interrupción:** cada chequeo escribe una fila `timestamp_utc,endpoint,http_code,latency_ms,status` en `sla-monitor.log` permitiendo calcular el downtime exacto y el porcentaje real de SLA.

### Pendiente por confirmar con el docente (Grupo 1)
- [ ] **Sigla `GDPE / GBPE`:** confirmar en clase/tutoría a qué término corresponde exactamente antes de la exposición del martes.

---

## 2. Minutos de Ejecución CI/CD y GitHub Education (Grupo 2)

### Consumo de Minutos en GitHub Actions
| Tipo de Repositorio | Plan | Minutos incluidos / mes | Almacenamiento de artefactos |
| :--- | :--- | :--- | :--- |
| **Público** *(Citamed actual)* | Todos | **Ilimitados (gratis)** | 500 MB (Free) / 2 GB (Pro) |
| **Privado** | GitHub Free | 2,000 min/mes | 500 MB |
| **Privado** | GitHub Pro *(Student Pack)* | 3,000 min/mes | 2 GB |

### Factores que afectan el consumo (Multiplicadores de Runner)
| Sistema Operativo del Runner | Multiplicador | Ejemplo: job de 3 min reales |
| :--- | :--- | :--- |
| **Linux (`ubuntu-latest`)** *(usado en Citamed)* | **1x** | Consume **3 min** |
| Windows (`windows-latest`) | 2x | Consume **6 min** |
| macOS (`macos-latest`) | 10x | Consume **30 min** |

### Optimizaciones aplicadas en `.github/workflows/ci.yml`
- Uso exclusivo de **`ubuntu-latest`** (factor 1x).
- **`concurrency: cancel-in-progress: true`**: si un desarrollador sube 3 commits seguidos a una PR, cancela los 2 builds anteriores en vez de gastar minutos duplicados.
- **Caché de `npm`** (`cache: npm` en `actions/setup-node@v4`): evita descargar paquetes en cada corrida.
- **Dónde consultar el consumo:** `GitHub → Settings → Billing and licensing → Plans and usage → Actions`.

### GitHub Education — Student Developer Pack
- **Cómo verificar:** entrar a `https://education.github.com/pack` con correo institucional `@uce.edu.ec` y comprobante de matrícula/carnet vigente.
- **Herramientas aprovechadas en Citamed:**
  1. **GitHub Pro:** repositorios privados avanzados, reglas de protección de ramas y 3,000 min/mes.
  2. **Microsoft Azure (\$200 USD crédito):** alojamiento IaaS de la VM Ubuntu de producción (`20.236.68.177`, NSG con TCP 80/443 y UDP 443).
  3. **Namecheap (`.me`):** dominio gratuito **`https://citamed.me`** por 1 año con HTTPS automático vía Caddy + Let's Encrypt.
