# Citamed — Agendamiento Médico Vinculado a Inventario Crítico

Plataforma **Micro-SaaS B2B** diseñada para consultorios odontológicos, estéticos y podológicos (1 a 3 sillones) que vincula en tiempo real la disponibilidad de la agenda médica con el **Top 15 de insumos críticos** mediante contabilidad de inventario en dos fases (*Stock Físico*, *Stock Comprometido* y *Stock Disponible Real*) y **Bloqueo Preventivo**.

## Novedades en integración (`v0.3.0` — Gestión Clínica Integral para Clínica Única)

> **Alcance actual:** Esta entrega opera sobre la instancia de demostración **Clínica Dental Sonrisa Integral** (incluyendo creación y administración de usuarios internos). El alta multi-clínica / onboarding de nuevas instancias independientes queda planificado para **`v1.0.0`**.

1. **Rediseño UX/UI Clínico:**
   - Sistema visual basado en papel clínico cálido (`#f7f8f6`), tinta en 4 niveles, acento teal quirúrgico (`#0b726d`), tipografía **Plus Jakarta Sans + JetBrains Mono** (números tabulares) y riel lateral unificado (`AppLayout`).
   - Transiciones táctiles rápidas (`--ease-out`), soporte `prefers-reduced-motion`, foco accesible y superficies de navegador estilizadas.

2. **Calendario Mensual Interactivo en `/agendar`:**
   - Nuevo componente `CalendarioMes` que muestra días laborales del especialista seleccionado, ocupación real del mes por día y selección directa de franjas horarias.

3. **Agenda por Períodos estilo Google Sheets en `/agenda`:**
   - Selector de granularidad **Día · Semana (eligiendo semana ISO) · Mes (eligiendo mes) · Año · Rango personalizado**.
   - Tabla estilo hoja de cálculo (`TablaCitasSheets`) con numeración de filas, encabezados fijos ordenables, búsqueda instantánea, filtros por especialista/servicio/estado, densidad compacta/cómoda, acciones rápidas en línea y **exportación a CSV (UTF-8 BOM)** lista para Google Sheets o Excel.
   - Soporte backend en `GET /api/citas?desde=YYYY-MM-DD&hasta=YYYY-MM-DD` (con filtros opcionales `especialistaId`, `servicioId`, `estado`, `q`) manteniendo 100% compatibilidad con `?fecha=YYYY-MM-DD`.

4. **Suite de Administración para Clínica Única (`/administracion` + `/inventario` + `/registro`):**
   - **Registro de usuarios (`/registro` y `POST /api/auth/register`):** alta interna en Clínica Sonrisa con Argon2id y emisión inmediata de JWT con permisos.
   - **Usuarios y Permisos (`/api/admin/usuarios`):** crear/editar/desactivar personal y activar o revocar permisos granulares (`agenda:ver`, `agenda:gestionar`, `citas:agendar`, `inventario:ver`, `inventario:gestionar`, `especialistas:gestionar`, `servicios:gestionar`, `usuarios:gestionar`).
   - **Especialistas y Horarios (`/api/admin/especialistas`):** CRUD de especialistas + editor interactivo de días laborales y jornada horaria semanal con invalidación automática de caché Redis.
   - **Productos/Insumos (`/api/insumos`) y Servicios Clínicos (`/api/admin/servicios`):** alta, edición y baja lógica segura además de reposición y recetas.
   - **Migración SQL:** `database/migrations/0006_gestion_clinica_permisos.sql` + cuenta `OWNER` de demostración en `database/seeds/seed.sql` (`admin@sonrisaintegral.ec` / `ClinicaDemo2026!`).
   - **Guía de integración y despliegue (`v0.3.0`):** [docs/GUIA_INTEGRACION_STUDIO_v030.md](docs/GUIA_INTEGRACION_STUDIO_v030.md).

---

## Enlaces del Proyecto
- **Producción (HTTPS en Azure + Caddy):** https://citamed.me
- **Jira (Tablero Scrum `ACM`):** https://uce-team-zvbuh0am.atlassian.net/jira/software/projects/ACM
- **Confluence (Documentación AI-Ready `ADCM`):** https://uce-team-zvbuh0am.atlassian.net/wiki/spaces/ADCM/overview
- **Guía de Defensa DevOps & Arquitectura (desde 0):** [docs/GUIA_DEFENSA_DEVOPS.md](docs/GUIA_DEFENSA_DEVOPS.md)
- **Monitoreo SLA, Minutos CI/CD y GitHub Education:** [docs/MONITOREO_SLA_Y_CICD.md](docs/MONITOREO_SLA_Y_CICD.md)
- **Persistencia políglota y pruebas backend:** [docs/PERSISTENCIA_POLIGLOTA.md](docs/PERSISTENCIA_POLIGLOTA.md) · [docs/PRUEBAS_BACKEND.md](docs/PRUEBAS_BACKEND.md)

---

## Arquitectura del Sistema

### 1. Stack y Diseño (DDD + Atomic Design)
- **Backend (`apps/api`):** TypeScript + **NestJS** bajo **Monolito Modular + DDD**, autenticación JWT + Argon2id y aislamiento multi-tenant con **Row-Level Security (RLS)** y dos pools dedicados (`agenda_app` y `agenda_auth`).
- **Frontend (`frontend`):** React 19 + TypeScript + Vite + Tailwind CSS v4 organizado bajo **Atomic Design** (`atoms/`, `molecules/`, `organisms/`, `templates/`, `pages/`).
- **Infraestructura y SSL (`infra/`):** **Docker Compose** + **Caddy 2** (Reverse Proxy con certificados HTTPS/SSL automáticos vía Let's Encrypt).
- **CI/CD y QA (`.github/workflows/`):** **GitHub Actions** (`ci.yml` + `cd.yml`) + **SonarQube Cloud** (`sonar-project.properties`).

### 2. Persistencia Políglota (`infra/docker/docker-compose.prod.yml`)
| Tipo | Motor | Rol en Citamed |
| :--- | :--- | :--- |
| **SQL Relacional** | **PostgreSQL 16** | Núcleo transaccional ACID: citas, anti-solapamiento (`EXCLUDE USING gist`), RLS multi-tenant e inventario en 2 fases (`FOR UPDATE`). |
| **NoSQL Key-Value** | **Redis 7** | Caché de catálogos (`servicios`, `especialistas`) y rate-limiting en `/api/auth/login`. |
| **Multimedia / Objetos** | **MinIO (S3)** | Almacenamiento privado de comprobantes PDF de cita; PostgreSQL guarda solo la clave del objeto. |
| **Búsqueda Full-Text** | **PostgreSQL FTS** | Búsqueda en español de pacientes y códigos `CITA-XXX`; Elasticsearch queda opcional para evolución futura. |

---

## Estructura del Repositorio

```text
Citamed/
├── .github/workflows/          # Pipelines CI (lint, build, tests, SonarQube) y CD (SSH Deploy)
├── apps/api/                   # Backend NestJS (API REST, JWT + Argon2id, RLS multi-tenant)
├── database/                   # Migraciones SQL versionadas, RLS, roles dev y seeds idempotentes
├── docs/                       # Guía de Defensa desde 0, SLA, CI/CD y documentación técnica
├── frontend/                   # SPA React + TypeScript + Vite + Tailwind CSS v4
├── infra/
│   ├── caddy/Caddyfile         # Reverse Proxy + HTTPS automático Let's Encrypt
│   └── docker/                 # Dockerfiles multi-stage, nginx SPA, docker-compose.prod.yml y .env.prod.example
├── scripts/                    # Bootstrap de VM Ubuntu, init de roles PostgreSQL y monitor SLA
├── AGENTS.md                   # Contexto de integración para agentes IA (Jira, Confluence, GitHub)
└── sonar-project.properties    # Configuración de análisis estático en SonarQube Cloud
```

---

## Levantar el Proyecto

### Desarrollo local — Base de Datos y Backend (`apps/api`)
```bash
docker compose up -d postgres redis minio
cd apps/api
cp .env.example .env
npm ci
npm run start:dev
```
- **Migraciones (`database/migrations/`):** `0001_inits_schema.sql` (esquema + RLS + `EXCLUDE USING gist`), `0002_compatibilidad_citas_login.sql`, `0003_inventario_movimientos.sql` (reservas de insumos por cita + auditoría de movimientos), `0004_mfa_cuenta_demo_bodega.sql` (deshabilita MFA solo para la cuenta demo de Bodega) y `0005_persistencia_poliglota.sql` (clave del adjunto e índices FTS).
- **Seed local (`database/seeds/seed.sql`):** incluye `recepcion@sonrisaintegral.ec` y `bodega@sonrisaintegral.ec` (contraseña solo dev: `ClinicaDemo2026!`), ocho insumos odontológicos y recetas para `PRO-001` y `PRO-002`. La carga es idempotente y establece el contexto RLS del consultorio demo.
- **Endpoints v0.1.0:**
  - `GET /api/health` (`200` / `503` verificando PostgreSQL)
  - `POST /api/auth/login` (`{ accessToken, tokenType, expiresIn, user }`)
  - `GET /api/servicios` y `GET /api/especialistas` (`{ data: [...] }`, requiere Bearer JWT)
  - `GET /api/citas?fecha=YYYY-MM-DD`, `POST /api/citas` (`201` / `409 SCHEDULE_OVERLAP`) y `PATCH /api/citas/:id/estado` (`{ data }`)
  - `POST /api/citas/:id/adjunto` y `GET /api/citas/:id/adjunto` (PDF multipart y descarga autenticada); `GET /api/busqueda?q=...` (código CITA o texto del paciente).
  - `GET /api/insumos`, `POST /api/insumos/:id/reponer` y `GET/PUT /api/servicios/:id/receta` (JWT requerido; escritura exclusiva de `ADMIN_BODEGA`).
  - Las citas `PROCEDIMIENTO` comprometen Stock Disponible Real al reservar, consumen Stock Físico al completar y liberan stock al cancelar; faltantes responden `409 STOCK_INSUFICIENTE`.
- **Redis:** cachea catálogos por consultorio durante 60 s y limita el login a cinco intentos por correo cada 15 min. Si Redis no está disponible, el rate limit continúa con estado local del proceso.

Si PostgreSQL ya tenía un volumen de desarrollo antes de agregar la migración `0003` y aún no la aplicaste, ejecuta:

```bash
docker compose exec -T postgres psql -U postgres -d citamed -f - < database/migrations/0003_inventario_movimientos.sql
```

Para una base existente a la que le falte la migración `0004`, aplica solo ese archivo una vez desde la raíz del repositorio:

```bash
docker compose exec -T postgres psql -U postgres -d citamed -f - < database/migrations/0004_mfa_cuenta_demo_bodega.sql
```

Para un volumen de PostgreSQL existente al que le falte T1.8, aplica también `0005` una vez:

```bash
docker compose exec -T postgres psql -U postgres -d citamed -f - < database/migrations/0005_persistencia_poliglota.sql
```

La inicialización automática de migraciones, seed y roles se ejecuta al crear un volumen nuevo. Si el volumen ya existía, carga los insumos y recetas una vez con el seed idempotente:

```bash
docker compose exec -T postgres psql -U postgres -d citamed -f /seeds/seed.sql
```

### Pruebas de integración de inventario

Desde `apps/api`, el siguiente comando inicia un PostgreSQL Docker aislado, aplica migraciones y seed, ejecuta el seed una segunda vez, imprime los conteos de insumos y recetas y prueba los endpoints junto con la reserva/consumo de stock. Al terminar elimina el contenedor y volumen de prueba:

```bash
npm run test:inventory:docker
```

### Desarrollo local — Frontend
```bash
cd frontend
cp .env.example .env
npm ci
npm run dev
```

### Pruebas de backend

Desde `apps/api`, ejecuta `npm test` y `npm run test:coverage`. Para levantar PostgreSQL, Redis y S3 compatible desechables y probar concurrencia, búsqueda, PDF y rate limit, ejecuta `npm run test:integration:docker`. Consulta [docs/PRUEBAS_BACKEND.md](docs/PRUEBAS_BACKEND.md).

### Producción / Staging — Stack Completo con Docker Compose + SSL
```bash
# 1. Crear archivo de variables con secretos reales (NO subir a Git)
cp infra/docker/.env.prod.example infra/docker/.env.prod

# 2. Levantar stack core (PostgreSQL + Redis + MinIO + API + Web + Caddy HTTPS)
docker compose -f infra/docker/docker-compose.prod.yml --env-file infra/docker/.env.prod up -d --build

# 3. Opcional: activar también Elasticsearch (requiere >= 2-4 GB RAM)
docker compose -f infra/docker/docker-compose.prod.yml --env-file infra/docker/.env.prod --profile search up -d --build
```

---

## Flujo de Trabajo (GitFlow y Auditoría de PRs)
- **Ramas:** `main` (producción + tags `v0.1.0`, `v0.2.0`), `develop` (integración), `feature/ACM-<N>-descripcion`.
- **Commits y PRs:** incluir siempre la clave de Jira (`feat(ACM-<N>): ...`).
- **Contratos JSON y Glosario DDD:** consultar en Confluence `00 — Contexto Maestro de Ejecución y Entrega` y `01 — Convenciones DDD y Lenguaje Ubicuo`.

---

## Equipo (Grupo 5 — Integración)
- **Jhonathan Josue Coronel Herrera** — Backend, PostgreSQL, DDD e Inventario
- **Marcos Brayan Burga Suarez** — Frontend Agendamiento (`/login`, `/agendar`) y Figma Atomic Design
- **Carlos Daniel Quiros Chulca** — Frontend Operación (`/agenda`, `/inventario`) y QA E2E
- **Fernando Santiago Lincango Callatasig** — DevOps, Docker, CI/CD, SonarQube, SLA y Documentación
