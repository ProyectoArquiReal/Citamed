# Guía de Integración y Despliegue — Citamed Studio (`v0.3.0`)

Esta guía resume qué trae la integración desde el fork (`Santy4lv/Citamed`), qué ajustes de seguridad/base de datos se aplicaron antes de abrir el Pull Request hacia `develop`, cómo probarlo localmente y **qué pasos son obligatorios en la VM de Azure antes de promoverlo a `main`**.

---

## 1. Contexto y Alcance (`v0.3.0` vs `v1.0.0`)

- **Versión objetivo:** `v0.3.0` (**no** `v1.0.0`).
  - Los `package.json` (`apps/api/package.json` y `frontend/package.json`) permanecen temporalmente en `0.2.1` mientras se cierra el PR #33 (`hotfix/v0.2.1-ortografia-version`); el bump a `0.3.0` se realizará al cortar la rama `release/v0.3.0`.
- **Alcance funcional incluido:**
  - Rediseño UX/UI clínico (`AppLayout`, paleta papel clínico/teal, tipografía Plus Jakarta Sans + JetBrains Mono).
  - Calendario mensual interactivo en `/agendar` (`CalendarioMes`).
  - Agenda por períodos estilo Google Sheets en `/agenda` (`SelectorPeriodo`, `TablaCitasSheets`, exportación CSV UTF-8 BOM y `GET /api/citas?desde=...&hasta=...`).
  - Suite de administración para clínica única (`/administracion`, `/inventario`, `/registro`):
    - Creación y gestión de usuarios internos dentro de **Clínica Dental Sonrisa Integral** (`POST /api/auth/register`, `/api/admin/usuarios`) con permisos granulares (`TEXT[]`).
    - Gestión de especialistas y horarios (`/api/admin/especialistas`) con invalidación de caché Redis.
    - Gestión de insumos/productos (`/api/insumos`) y servicios clínicos (`/api/admin/servicios`).
- **Qué queda fuera de esta versión (reservado para `v1.0.0`):**
  - El registro de **nuevas clínicas/instancias** independientes (onboarding multi-tenant con su propio `OWNER`, catálogo y configuración separada). Para la demo actual todo opera sobre la instancia única **Clínica Dental Sonrisa Integral**.

---

## 2. Correcciones aplicadas en esta integración

Durante la auditoría de `database/migrations/0006_gestion_clinica_permisos.sql` se detectaron y corrigieron 3 puntos en la rama `integration/citamed-studio-v0.3.0`:

1. **`scripts/init-postgres-roles.sh`:** Se agregó la columna `permisos` al `GRANT SELECT (...) ON public.usuarios TO agenda_auth;`, ya que en un arranque limpio el rol `agenda_auth` se crea *después* de ejecutar `/migrations/*.sql`.
2. **`database/seeds/seed.sql`:** Se añadió un `UPDATE usuarios SET permisos = ... WHERE cardinality(permisos) = 0;` idempotente después del `INSERT INTO usuarios`, ya que `seed.sql` corre *después* de `0006` en volúmenes vacíos y los usuarios demo habrían quedado con `permisos = '{}'`.
3. **`README.md`:** Se retiró la nota temporal de "Fork Independiente (`v1.0.0-studio`)" y se documentó el alcance real de `v0.3.0`.

---

## 3. Cómo probar localmente

### 3.1. Traer la rama de integración
```bash
git fetch origin
git checkout integration/citamed-studio-v0.3.0
git pull origin integration/citamed-studio-v0.3.0
```

### 3.2. Levantar el stack con Docker Compose (entorno limpio recomendado)
Si quieres probar desde cero (incluyendo `0006` + `seed.sql` + `init-postgres-roles.sh`):
```bash
docker compose -f infra/docker/docker-compose.dev.yml down -v
docker compose -f infra/docker/docker-compose.dev.yml up -d --build
```
*(Si ya tienes un volumen levantado con datos previos, aplica `database/migrations/0006_gestion_clinica_permisos.sql` manualmente como se indica en la sección 5).*

### 3.3. Credenciales de demostración (`Clínica Dental Sonrisa Integral`)
- **Propietario (`OWNER`):** `admin@sonrisaintegral.ec` / `ClinicaDemo2026!`
- **Recepción (`RECEPCIONISTA`):** `recepcion@sonrisaintegral.ec` / `ClinicaDemo2026!`
- **Bodega (`ADMIN_BODEGA`):** `bodega@sonrisaintegral.ec` / `ClinicaDemo2026!`

### 3.4. Pruebas automatizadas locales
```bash
# Backend
cd apps/api
npm run build
npm test

# Frontend
cd ../../frontend
npm run build
npm test
```

---

## 4. Checklist de revisión del PR hacia `develop`

Antes de aprobar y hacer merge del PR hacia `develop`, verificar:

- [ ] **Destino del PR:** apunta a `develop` (**NUNCA** directo a `main`, porque `main` dispara `.github/workflows/cd.yml` hacia Azure).
- [ ] **Workflows en verde:** `ci.yml` (unitarias + builds) y `e2e.yml` (Playwright) pasan sin errores.
- [ ] **Flujos clave en UI:**
  - Login con `admin@sonrisaintegral.ec` y verificación de permisos en `/administracion`.
  - Comportamiento de `/registro` (`POST /api/auth/register`): confirmar que crea usuarios dentro de Clínica Sonrisa con el rol/permisos esperados para la demo.
  - Agendar cita desde `/agendar` con `CalendarioMes` y verificar bloqueo preventivo de stock.
  - Visualizar `/agenda` en modos Día/Semana/Mes y exportar CSV.

---

## 5. Procedimiento OBLIGATORIO antes de llevar `v0.3.0` a `main` (Producción Azure VM)

> ⚠️ **ADVERTENCIA CRÍTICA:** El workflow `.github/workflows/cd.yml` ejecuta `git pull` + `docker compose up -d --build`, pero **NO aplica migraciones SQL pendientes** sobre un volumen `citamed_pgdata` ya existente en la VM de Azure. Si haces merge a `main` sin aplicar la migración `0006`, el backend fallará con `column "permisos" does not exist`.

Cuando `develop` esté validado y vayas a promover `release/v0.3.0` -> `main`:

### Paso 1: Conectarse por SSH a la VM de Azure y respaldar la base de datos
```bash
cd /opt/citamed
mkdir -p backups
docker exec citamed-postgres pg_dump -U postgres -d citamed > "backups/citamed_pre_v030_$(date +%F_%H%M%S).sql"
```

### Paso 2: Aplicar la migración `0006` en el contenedor `citamed-postgres`
*(Después de hacer `git fetch` o una vez que `0006_gestion_clinica_permisos.sql` esté en `/opt/citamed/database/migrations/`):*
```bash
docker exec -i citamed-postgres psql -U postgres -d citamed < database/migrations/0006_gestion_clinica_permisos.sql
```

*(Opcional para la demo, si necesitas el usuario `OWNER` `admin@sonrisaintegral.ec` en la BD existente de producción):*
```bash
docker exec -i citamed-postgres psql -U postgres -d citamed < database/seeds/seed.sql
```

### Paso 3: Verificar que columnas, permisos y `agenda_auth` quedaron correctos
```bash
docker exec -it citamed-postgres psql -U postgres -d citamed -c "SELECT email, rol, permisos FROM usuarios;"
```
Confirmar que ningún usuario activo tenga `permisos = {}`.

### Paso 4: Promover a `main` (release) y verificar despliegue
1. Crear `release/v0.3.0` desde `develop` y actualizar `version` a `0.3.0` en `apps/api/package.json` y `frontend/package.json` (y `frontend/src/constants/version.ts` si aplica).
2. Abrir PR `release/v0.3.0` -> `main`.
3. Tras el merge a `main`, verificar la ejecución de `CD — Despliegue a Producción` en GitHub Actions y comprobar `https://citamed.me/api/health`.
4. Etiquetar el release: `git tag -a v0.3.0 -m "Release v0.3.0 - Citamed Studio (Clínica Única)" && git push origin v0.3.0`.

### Paso 5: Plan de Rollback (si algo falla en producción)
1. Revertir `main` al tag estable anterior (`v0.2.0` / `v0.2.1`) o restaurar el backup:
   ```bash
   docker exec -i citamed-postgres psql -U postgres -d citamed < backups/citamed_pre_v030_YYYY-MM-DD_HHMMSS.sql
   ```
2. La columna `permisos` en `usuarios` es aditiva (`ADD COLUMN IF NOT EXISTS ... DEFAULT '{}'`), por lo que la versión anterior de la API sigue siendo compatible a nivel de esquema si solo se revierte el código.
