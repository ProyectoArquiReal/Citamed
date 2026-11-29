# Guía de Defensa desde Cero — DevOps, Infraestructura, CI/CD, QA y Arquitectura (Citamed)

> **Para quién es esta guía:** Está escrita desde **cero** para que Fernando (y cualquier integrante del equipo) entienda y pueda **defender con seguridad cada archivo, tecnología y decisión arquitectónica** en la exposición del martes, conectando la teoría de los **Grupos 1, 2, 3, 4 y 5** con su aplicación real en **Citamed**.

---

## 1. Mapa General de lo que Construimos (y qué archivo hace qué)

```text
Internet (Usuario en navegador HTTPS)
   │  Puerto 443 (TLS/SSL automático por Let's Encrypt)
   ▼
┌──────────────────────────────────────────────────────────────────────┐
│  Droplet Ubuntu en DigitalOcean (IaaS — Firewall UFW: 22, 80, 443)   │
│                                                                      │
│   ┌─────────────────────────┐                                        │
│   │  Caddy 2 (Reverse Proxy)│  infra/caddy/Caddyfile                 │
│   └───────┬─────────┬───────┘                                        │
│           │         │  Red interna privada Docker: `citamed_net`     │
│     /*    │         │   /api/*                                       │
│           ▼         ▼                                                │
│   ┌───────────┐  ┌───────────────┐                                   │
│   │ Web Nginx │  │ API NestJS    │  infra/docker/Dockerfile.web/api  │
│   │ (React)   │  │ (DDD Modular) │                                   │
│   └───────────┘  └──┬───┬───┬──┬─┘                                   │
│                     │   │   │  │                                     │
│          ┌──────────┘   │   │  └───────────────┐                     │
│          ▼              ▼   ▼                  ▼                     │
│   ┌────────────┐  ┌───────┐ ┌────────┐  ┌──────────────────┐         │
│   │ PostgreSQL │  │ Redis │ │ MinIO  │  │ Elasticsearch    │         │
│   │ (SQL ACID) │  │(NoSQL)│ │ (S3)   │  │ (perfil search)  │         │
│   └────────────┘  └───────┘ └────────┘  └──────────────────┘         │
└──────────────────────────────────────────────────────────────────────┘
```

### Inventario de archivos DevOps del repositorio

| Archivo | Qué es y por qué existe |
| :--- | :--- |
| `infra/docker/Dockerfile.web` | Receta **Multi-Stage** para empaquetar el Frontend React en una imagen Nginx de ~45 MB (en vez de ~300 MB con Node). |
| `infra/docker/nginx.web.conf` | Configuración del servidor Nginx interno: compresión gzip, caché de assets, `/health` y `try_files ... /index.html` para que React Router no dé error 404 al recargar `/agenda`. |
| `infra/docker/Dockerfile.api` | Receta **Multi-Stage** para compilar NestJS (`dist/main.js`), correr sobre `node:22-bookworm-slim` (compatible nativo con `argon2`) y ejecutar como usuario sin privilegios (`USER node`). |
| `infra/docker/docker-compose.prod.yml` | **Infraestructura como Código (IaC)**: levanta los 6–7 servicios coordinados en una red privada con volúmenes persistentes, `healthcheck` y política `restart: unless-stopped`. |
| `infra/docker/.env.prod.example` | Plantilla segura de variables de entorno (se versiona en Git **sin secretos reales**; en el servidor se copia a `.env.prod`). |
| `infra/caddy/Caddyfile` | Proxy inverso que enruta `/api/*` al backend y `/*` al frontend bajo el **mismo dominio**, obtiene/renueva el certificado **SSL/HTTPS gratis** con Let's Encrypt y añade cabeceras OWASP (HSTS, X-Frame-Options). |
| `.github/workflows/ci.yml` | **Integración Continua (CI):** corre en cada PR a `develop`/`main` → lint (`oxlint`), compilación TypeScript/Vite/NestJS, tests, validación de Docker y análisis estático en **SonarQube Cloud**. |
| `.github/workflows/cd.yml` | **Despliegue Continuo (CD):** corre al hacer merge a `main` o publicar tag `v*` → entra por SSH al Droplet, hace `git pull`, reconstruye contenedores y ejecuta un *smoke test* HTTPS a `/api/health`. |
| `sonar-project.properties` | Le indica a **SonarQube Cloud** qué carpetas analizar (`frontend/src`, `apps/api/src`) y qué excluir (`node_modules`, `dist`, `mocks`). |
| `scripts/bootstrap-droplet.sh` | Prepara un servidor Ubuntu nuevo en 1 comando: actualiza SO, instala Docker, cierra firewall UFW (solo 22/80/443) y crea 2 GB de swap para evitar caídas por RAM. |
| `scripts/healthcheck-sla.sh` | Mide disponibilidad y latencia de `/` y `/api/health`, guardando historial CSV (`sla-monitor.log`) para auditar **SLA** y tiempos de caída. |

---

## 2. Explicación desde Cero de cada Concepto (Grupos 1 a 5)

### GRUPO 1 — Infraestructura en la Nube y Sistemas Operativos

#### 2.1. Modelos de servicio en la nube: IaaS vs PaaS vs SaaS
Imagina que quieres comer pizza:
- **On-Premise (servidor propio):** compras el horno, haces la masa, cocinas y lavas los platos.
- **IaaS (*Infrastructure as a Service* — ej. DigitalOcean Droplet, AWS EC2):** el proveedor te alquila el hardware, la red física y la máquina virtual; **tú administras el sistema operativo (Ubuntu), sus actualizaciones, el firewall, Docker y tu aplicación**.
  - *En Citamed:* usamos un **Droplet de DigitalOcean (IaaS)** gracias a los créditos del GitHub Student Developer Pack. Por eso existe `scripts/bootstrap-droplet.sh`: en IaaS, parchear el SO y configurar el firewall es responsabilidad nuestra.
- **PaaS (*Platform as a Service* — ej. Railway, Render, Vercel):** el proveedor administra también el SO y el runtime; tú solo subes código.
- **SaaS (*Software as a Service* — ej. Jira, Confluence, GitHub, y el propio Citamed para los consultorios):** el usuario final solo entra por navegador y paga una suscripción sin administrar nada técnico.

#### 2.2. Bare Metal vs Virtualización vs Contenedores (Docker)
- **Bare Metal:** un servidor físico dedicado 100% a un único sistema operativo. Máximo rendimiento, pero caro y lento de escalar.
- **Virtualización (Máquinas Virtuales / VM):** un *hipervisor* divide un servidor físico en varias VMs; **cada VM instala su propio sistema operativo completo (kernel incluido)**, consumiendo varios GB de RAM y tardando minutos en arrancar. Un Droplet de DigitalOcean es una VM.
- **Contenedores (Docker):** corren **encima del kernel del sistema operativo anfitrión** (nuestro Droplet Ubuntu) aislando únicamente procesos, red y sistema de archivos. Arrancan en segundos y consumen megabytes en lugar de gigabytes.
  - *En Citamed:* sobre 1 sola VM (Droplet IaaS) corremos 6 contenedores aislados (`caddy`, `web`, `api`, `postgres`, `redis`, `minio`) comunicados por una red virtual privada (`citamed_net`).

#### 2.3. ¿Qué es Multi-Stage Build en Docker?
En `Dockerfile.web` tenemos dos bloques `FROM`:
1. `FROM node:22-alpine AS builder`: tiene Node.js y npm para compilar TypeScript + React en archivos estáticos HTML/JS/CSS (`dist/`).
2. `FROM nginx:1.27-alpine AS runtime`: descarta todo lo anterior y copia **solo** la carpeta `dist/`.
- **Beneficio defendible:** baja la imagen de ~300 MB a ~45 MB, acelera el despliegue en CI/CD y evita dejar compiladores o código fuente en producción.

#### 2.4. Disponibilidad y SLA (*Service Level Agreement*)
- **SLA:** acuerdo contractual/operativo que define qué porcentaje del tiempo el servicio debe estar operativo.
- **Fórmula:** `Disponibilidad (%) = ((Tiempo Total - Tiempo de Interrupción) / Tiempo Total) × 100`.
  - `99.0%` permite ~7.3 horas de caída al mes.
  - `99.9%` ("tres nueves") permite ~43.8 minutos al mes.
- **Flujo de monitoreo y recuperación en Citamed:**
  1. **Detección interna (Docker):** `HEALTHCHECK` en cada contenedor revisa `/api/health` y `pg_isready` cada 10–30s.
  2. **Recuperación automática:** `restart: unless-stopped` reinicia cualquier servicio caído sin intervención humana (RTO de segundos).
  3. **Detección externa:** monitor HTTP (UptimeRobot gratuito + `scripts/healthcheck-sla.sh`) consulta `https://<dominio>/api/health` cada 5 min y registra cada interrupción en log CSV.
- **Nota pendiente (Grupo 1):** recordar consultar con el docente el significado exacto de la sigla `GDPE / GBPE` antes de la exposición.

---

### GRUPO 2 — Control de Versiones, CI/CD, GitHub Education y Bases de Datos Políglotas

#### 2.5. Git, GitFlow y Pull Requests
- **Git** guarda instantáneas (*commits*) de la historia del proyecto de forma distribuida.
- **GitFlow en Citamed:**
  - `main`: código estable en producción (etiquetado con `v0.1.0`, `v0.2.0`). Cada merge aquí dispara el despliegue automático (`cd.yml`).
  - `develop`: rama de integración donde convergen las funcionalidades terminadas.
  - `feature/ACM-<N>-descripcion`: rama efímera por tarea de Jira.
- **Pull Request (PR):** mecanismo de revisión antes de integrar código. En Citamed, incluir `ACM-<N>` en rama/commit/PR enlaza automáticamente el código con la tarjeta de **Jira**.

#### 2.6. CI/CD con GitHub Actions (Variables, Secretos y Minutos)
- **CI (*Continuous Integration* — `ci.yml`):** cada vez que alguien abre o actualiza una PR, GitHub levanta un servidor Linux temporal (*runner* `ubuntu-latest`) que instala dependencias, corre linter, compila Frontend/Backend, ejecuta pruebas, valida `docker-compose.prod.yml` y manda el código a **SonarQube Cloud**. Si algo falla, bloquea el merge.
- **CD (*Continuous Deployment* — `cd.yml`):** cuando una PR aprobada entra a `main`, GitHub Actions se conecta por SSH al Droplet, descarga `main`, reconstruye contenedores y prueba `https://<dominio>/api/health`.
- **Variables vs Secretos:**
  - **Variables (`vars.*`):** datos no confidenciales visibles en logs (`DEPLOY_PATH`, `APP_DOMAIN`).
  - **Secretos (`secrets.*`):** credenciales cifradas que GitHub **enmascara (`***`)** en los logs (`DROPLET_SSH_KEY`, `DROPLET_HOST`, `SONAR_TOKEN`). Jamás se guardan en el código.
- **Minutos de ejecución de CI/CD:**
  - En repositorios **públicos**: minutos **ilimitados y gratuitos**.
  - En repositorios **privados**: plan Free = **2,000 min/mes**; GitHub Pro (Student Pack) = **3,000 min/mes**.
  - **Multiplicador por runner:** Linux (`ubuntu-latest`) = **1x**, Windows = **2x**, macOS = **10x**. Por eso usamos `ubuntu-latest` y `concurrency: cancel-in-progress: true` (cancela corridas viejas al subir un nuevo commit).
  - Se consulta en: *GitHub → Settings → Billing and licensing → Actions*.

#### 2.7. GitHub Education (Student Developer Pack)
- Verificación usando correo institucional (`@uce.edu.ec`) + carnet/matrícula vigente en `education.github.com/pack`.
- Beneficios aplicados directamente en Citamed:
  - **GitHub Pro** (más minutos de Actions y protección avanzada de ramas).
  - **DigitalOcean** (\$200 USD de crédito para el Droplet de producción).
  - **Namecheap / `.tech`** (dominio gratuito por 1 año para configurar DNS registro `A` + HTTPS con Caddy).

#### 2.8. Bases de Datos Políglotas (Persistencia Políglota)
**Definición:** usar distintos motores de base de datos en un mismo sistema para que **cada motor resuelva el tipo de dato/consulta para el que fue diseñado**, en lugar de forzar todo a una sola base de datos.

En Citamed se justifica con 4 casos concretos:
1. **SQL Relacional — PostgreSQL 16:** datos estructurados con transacciones **ACID**. Protege contra doble reserva (`EXCLUDE USING gist`), aísla clínicas mediante **Row-Level Security (RLS)** y bloquea stock concurrente (`SELECT ... FOR UPDATE`).
2. **NoSQL Key-Value — Redis 7:** vive en memoria RAM (sub-milisegundo). Cachea catálogos muy leídos (`servicios`, `especialistas`) y cuenta intentos de login (*rate-limiting*). Configurado con `--maxmemory 128mb` y política `allkeys-lru` (evita llenar la RAM).
3. **Multimedia / Object Storage — MinIO (compatible con AWS S3):** guarda archivos binarios (comprobantes PDF de citas y adjuntos clínicos). PostgreSQL guarda solo la ruta/clave del archivo, manteniendo la BD relacional ligera y fácil de respaldar.
4. **Búsqueda Full-Text — Elasticsearch 8 (perfil opcional `search`):** búsqueda rápida con tolerancia a errores tipográficos (ej. buscar `"Jhoan"` y encontrar `"Juan"` o buscar por código `CITA-842`).
   - *Decisión clave de ingeniería:* Elasticsearch usa Java (JVM) y consume bastante RAM. Lo configuramos con `profiles: ["search"]` y heap limitado (`256m`) para activarlo solo en servidores con ≥ 2–4 GB RAM, manteniendo PostgreSQL Full-Text Search como respaldo en Droplets de 1 GB.

---

### GRUPO 3 — Gestión de Proyectos, Confluence y DDD / Lenguaje Ubicuo

- **Jira (`ACM`) vs YouTrack:** Jira ofrece integración nativa directa con GitHub (*GitHub for Atlassian*) y Confluence (`ADCM`). En Citamed cada tarjeta pasa por *Por hacer → En curso → En revisión → Listo* con trazabilidad automática a ramas y PRs.
- **Confluence (`ADCM`) AI-Ready:** centraliza el alcance, decisiones de arquitectura y contratos en 2 documentos maestros (`00 — Contexto Maestro` y `01 — Convenciones DDD`) para que humanos e IA trabajen con la misma verdad.
- **DDD (*Domain-Driven Design*) y Lenguaje Ubicuo:** es un vocabulario compartido entre negocio y código (`Cita`, `Servicio` [`VALORACION`/`PROCEDIMIENTO`], `Especialista`, `Insumo`, `RecetaItem`, `StockFisico`, `StockComprometido`, `StockDisponibleReal`, `BloqueoPreventivo`).
- **Seguridad Multi-Tenant (RLS) y Concurrencia en PostgreSQL (muy preguntado en defensas):**
  - *2 pools de conexión (`agenda_app` y `agenda_auth`):* `agenda_auth` solo puede leer columnas de login para identificar a qué consultorio pertenece el correo; luego `agenda_app` abre una transacción y ejecuta `set_config('app.current_consultorio_id', id, true)`. El `true` (`is_local`) garantiza que el tenant **solo dura esa transacción** y nunca contamina la siguiente petición del pool.
  - *Doble barrera contra doble agendamiento:* la API valida solapamiento antes de insertar, y además PostgreSQL tiene una restricción física `EXCLUDE USING gist` sobre el rango de horas (`tstzrange`). Si dos peticiones llegan en el mismo milisegundo, PostgreSQL rechaza la segunda con código `23P01` y la API responde **`409 Conflict`**.

---

### GRUPO 4 — Lenguajes, QA, SonarQube Cloud y Pruebas Automatizadas

- **TypeScript Full-Stack (NestJS + React/Vite):** un único lenguaje tipado en Backend y Frontend reduce errores de contrato JSON y facilita compartir reglas de negocio.
- **SonarQube Cloud (análisis estático):** inspecciona el código **sin ejecutarlo** buscando *Bugs*, *Vulnerabilidades de seguridad*, *Code Smells* (deuda técnica) y *Duplicación*. Se ejecuta automáticamente en `ci.yml` en cada PR y evalúa un **Quality Gate** (aprobado/reprobado).
- **Pirámide de Pruebas en Citamed:**
  - *Unitarias / Integración Backend:* test crítico de concurrencia (10 peticiones simultáneas por el último insumo → **1 `201 Created` y 9 `409 Conflict`**).
  - *E2E en navegador (Selenium / Playwright):* simula un usuario real recorriendo login → reserva última unidad → bloqueo en segundo intento → cancelación → liberación de stock.
- **Equivalencia GitHub Actions ↔ Jenkins:** ambos son orquestadores de pipelines CI/CD. Jenkins requiere instalar y mantener un servidor propio (más RAM/mantenimiento); GitHub Actions es *serverless* integrado al repositorio, ejecutando los mismos pasos (build, SonarQube, tests, deploy) con cero infraestructura extra que mantener.

---

## 3. Banco de 10 Preguntas Difíciles del Docente (con Respuesta Lista)

1. **¿Por qué usan Caddy en lugar de exponer directo el puerto 3000 de NestJS y el 5173 de Vite?**
   > Porque Caddy actúa como **Reverse Proxy** y único punto de entrada (puertos 80/443). Gestiona certificados SSL/HTTPS automáticamente con Let's Encrypt, añade cabeceras de seguridad (HSTS, X-Frame-Options), oculta la red interna Docker (`citamed_net`) y sirve `/api/*` y `/*` bajo el mismo dominio eliminando problemas de CORS.

2. **¿Por qué ninguna base de datos tiene sección `ports:` en `docker-compose.prod.yml`?**
   > Por **defensa en profundidad**. Si publicamos el puerto `5432` o `6379` al host, quedan expuestos a escaneos e intentos de fuerza bruta en internet. Al no exponer puertos, solo los contenedores dentro de `citamed_net` (como `api`) pueden conectarse a PostgreSQL, Redis y MinIO.

3. **¿Cómo evitan que una clínica vea las citas o el stock de otra clínica en la misma base de datos?**
   > Con **Row-Level Security (RLS)** forzado (`FORCE ROW LEVEL SECURITY`) en PostgreSQL. Cada transacción establece `app.current_consultorio_id` de forma local (`is_local = true`). Incluso si un desarrollador olvida poner `WHERE consultorio_id = ...` en un `SELECT`, el motor de PostgreSQL filtra automáticamente las filas.

4. **¿Qué pasa si dos recepcionistas reservan la última unidad de anestesia o el mismo horario al mismo milisegundo?**
   > Para horarios, PostgreSQL aplica una restricción `EXCLUDE USING gist` sobre `tstzrange` que bloquea solapamientos atómicamente (`23P01` → `409 Conflict`). Para insumos, usamos transacciones con bloqueo pesimista `SELECT ... FOR UPDATE`, asegurando que solo una petición obtenga `201 Created` y las demás `409 Conflict`.

5. **¿Por qué metieron Redis, MinIO y Elasticsearch si ya tenían PostgreSQL? ¿No es sobreingeniería?**
   > Cada motor tiene un rol específico: PostgreSQL garantiza integridad ACID; Redis acelera catálogos repetitivos y aplica rate-limit en memoria; MinIO evita inflar PostgreSQL con archivos PDF binarios; y Elasticsearch permite búsqueda tolerante a errores tipográficos. Además, pusimos Elasticsearch en un `profile` opcional (`--profile search`) precisamente para ser responsables con la RAM y el costo en servidores pequeños.

6. **¿Qué diferencia hay entre una Imagen y un Contenedor en Docker, y entre un Contenedor y una VM?**
   > Una **imagen** es la plantilla inmutable (el plano construido por el `Dockerfile`); un **contenedor** es una instancia en ejecución de esa imagen. A diferencia de una VM (que carga un sistema operativo completo sobre un hipervisor), los contenedores comparten el kernel del SO anfitrión (nuestro Droplet Ubuntu), por eso pesan megas y arrancan en segundos.

7. **¿Por qué usan `npm ci` en CI/Docker en lugar de `npm install`?**
   > Porque `npm ci` (*Clean Install*) instala exactamente las versiones bloqueadas en `package-lock.json` sin modificarlo, garantizando compilaciones 100% reproducibles entre la máquina del desarrollador, GitHub Actions y producción.

8. **¿Qué pasa si un contenedor se cae a las 3 de la mañana? ¿Cómo se mide el SLA?**
   > Todos los servicios tienen `restart: unless-stopped` y `HEALTHCHECK`, por lo que Docker los reinicia automáticamente en segundos. Externamente, UptimeRobot y `scripts/healthcheck-sla.sh` consultan `/api/health` periódicamente y registran cualquier caída para calcular el porcentaje de disponibilidad mensual.

9. **¿Cómo controlan que no se acaben los minutos de GitHub Actions?**
   > Primero, usamos runners `ubuntu-latest` (factor 1x en vez de 2x en Windows o 10x en macOS). Segundo, configuramos `concurrency: cancel-in-progress: true` para cancelar builds obsoletos en PRs activos. Tercero, en repositorios públicos los minutos son ilimitados, y en privados monitoreamos el consumo bajo los 2,000–3,000 min/mes del plan Free/Pro.

10. **¿Dónde están las contraseñas de la base de datos y la clave SSH? ¿No quedaron en GitHub?**
    > Nunca se versionan secretos en Git. En el repositorio solo existe `.env.prod.example` con placeholders. Las credenciales reales de despliegue viven cifradas en **GitHub Secrets** (enmascaradas en los logs) y el archivo `.env.prod` solo existe dentro del servidor protegido por permisos de Linux.

---

## 4. Checklist Manual (Lo único que necesitas hacer tú para encender Producción)

Todo el código de infraestructura y pipelines ya está creado. Cuando tengas acceso a tus cuentas, solo te falta hacer estos **5 pasos manuales (~20 minutos)**:

1. **Crear el Droplet en DigitalOcean (con crédito de GitHub Student Pack):**
   - Región: `NYC1` o `NYC3`, Imagen: `Ubuntu 24.04 LTS`, Plan: `Basic Regular 2 GB RAM` (o `1 GB RAM` sin `--profile search`).
   - Anota la **IP pública** del Droplet.
2. **Apuntar tu dominio gratuito (Namecheap / `.tech` del Student Pack):**
   - En el panel DNS de tu dominio, crea un **Registro `A`**: Host `@` (o `citamed`) → Valor `<IP_PUBLICA_DEL_DROPLET>`, TTL automático.
   - Verifica desde tu PC: `nslookup citamed.tudominio.tech` debe devolver la IP del Droplet.
3. **Preparar el servidor en 1 comando (conectado por SSH como `root`):**
   ```bash
   git clone https://github.com/ProyectoArquiReal/Citamed.git /opt/citamed
   cd /opt/citamed
   bash scripts/bootstrap-droplet.sh
   cp infra/docker/.env.prod.example infra/docker/.env.prod
   nano infra/docker/.env.prod   # Rellenar dominio y contraseñas fuertes
   ```
4. **Configurar GitHub Secrets y Variables (`Settings → Secrets and variables → Actions`):**
   - **Secrets:** `DROPLET_HOST`, `DROPLET_USER`, `DROPLET_SSH_KEY` (clave privada), `SONAR_TOKEN` (generado en https://sonarcloud.io).
   - **Variables:** `APP_DOMAIN` (ej. `citamed.tudominio.tech`), `DEPLOY_PATH` (`/opt/citamed`).
5. **Activar monitoreo externo gratuito (evidencia de SLA — Grupo 1):**
   - Crear cuenta gratis en **UptimeRobot** (`uptimerobot.com`) y añadir un monitor HTTP(S) cada 5 minutos apuntando a `https://<tu-dominio>/api/health`.
