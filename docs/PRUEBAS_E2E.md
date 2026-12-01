# Pruebas E2E automatizadas — Citamed (ACM-26 · Tema Grupo 4)

Pruebas **de punta a punta** en navegador real con **Playwright**: un script abre Chromium y usa la app como lo haría la recepcionista o el administrador de bodega.

## 1. Qué se prueba

### Suite `humo` (corre siempre, sin backend)
Frontend en modo datos de prueba (`VITE_USE_MOCKS=true`), siguiendo el contrato oficial.

| # | Prueba | Verifica |
|---|---|---|
| 1 | Recepción entra a `/agenda` | Login por rol y tablero del día |
| 2 | Completar una cita | Cambio de estado al instante, sin recargar |
| 3 | Cancelar una cita | Confirmación (`window.confirm`) y estado `CANCELADA` |
| 4 | Bodega repone un insumo en rojo | Modal de reposición y semáforo 🔴 → 🟢 |
| 5 | Recepción en `/inventario` | Modo consulta sin botones de reposición |

### Suite `flujo-critico` (backend real)
La regla de **Bloqueo Preventivo** del dominio (*Documentación 100% no fake*):

1. **Login** como recepcionista (un solo login: `/auth/login` tiene rate-limit en Redis).
2. **Reserva con la última unidad** en stock → `201 Created`; Disponible Real pasa de 1 a 0.
3. **Segundo intento**, en las dos barreras:
   - **Servidor:** otra recepcionista (segunda pestaña, otro especialista y horario) ya tenía el formulario lleno → **`409 Conflict` `STOCK_INSUFICIENTE`**.
   - **Pantalla:** quien entra después ve **"Stock insuficiente"** y el botón para continuar está deshabilitado.
4. **Cancelación** del primer turno desde `/agenda`.
5. **Validación de liberación**: Disponible Real vuelve a 1.

> Requiere el backend de inventario (**ACM-19**: `SELECT ... FOR UPDATE` al reservar/cancelar). Si no se definen `E2E_BASE_URL` y `E2E_PASSWORD`, la suite se **omite** (no falla).

## 2. Cómo ejecutar

```bash
cd frontend
npm ci
npx playwright install chromium   # solo la primera vez

npm run test:e2e:humo             # levanta Vite en modo datos de prueba y corre la suite de humo
npm run test:e2e:reporte          # abre el reporte HTML con videos y capturas
```

### Flujo crítico contra el backend real
> El frontend desplegado debe compilarse con `VITE_INVENTARIO=true`; si no, `/inventario` muestra "En construcción" y la prueba no puede leer el stock.

1. Cargar el escenario "última unidad" (idempotente):
   ```bash
   docker compose exec -T postgres psql -U <usuario> -d <bd> < frontend/e2e/fixtures/ultima-unidad.sql
   ```
2. Ejecutar (PowerShell):
   ```powershell
   $env:E2E_BASE_URL="https://citamed.me"; $env:E2E_PASSWORD="<contraseña de recepción>"; npm run test:e2e:critico
   ```

| Variable | Descripción | Por defecto |
|---|---|---|
| `E2E_BASE_URL` | Frontend conectado a la API | — (sin ella se levanta Vite con mocks) |
| `E2E_EMAIL` | Usuario RECEPCIONISTA | `recepcion@sonrisaintegral.ec` (seed) |
| `E2E_PASSWORD` | Contraseña (**nunca** en el código) | — |
| `E2E_SERVICIO` | Procedimiento con receta | `Endodoncia Unirradicular` |
| `E2E_INSUMO` | Insumo con la última unidad | `E2E Kit de endodoncia (última unidad)` |

## 3. Evidencia
Cada prueba graba **video** y **captura** (`frontend/test-results/`) y genera un **reporte HTML** (`frontend/playwright-report/`). En CI se publican como artefacto **`evidencia-e2e-playwright`** (14 días).

## 4. Integración continua — GitHub Actions
Workflow [`.github/workflows/e2e.yml`](../.github/workflows/e2e.yml):

- **Cada PR / push** que toca `frontend/` → suite `humo`.
- **Manual** (`Actions → E2E — Playwright → Run workflow`, opción *ejecutar_flujo_critico*) → también el flujo crítico contra el entorno desplegado, con secretos `E2E_BASE_URL`, `E2E_EMAIL` y `E2E_PASSWORD`.
- Siempre sube la evidencia, aunque una prueba falle.

**Minutos de CI:** la suite de humo tarda ~1–2 min (instalación de Chromium incluida), dentro del cupo gratuito de GitHub Actions.

## 5. Equivalencia con Jenkins
El mismo proceso en un `Jenkinsfile` declarativo:

```groovy
pipeline {
  agent { docker { image 'mcr.microsoft.com/playwright:v1.65.1-noble' } } // trae Chromium y dependencias
  environment {
    E2E_BASE_URL = credentials('citamed-e2e-base-url')
    E2E_PASSWORD = credentials('citamed-e2e-password')
  }
  stages {
    stage('Instalar')        { steps { dir('frontend') { sh 'npm ci' } } }
    stage('E2E humo')        { steps { dir('frontend') { sh 'npm run test:e2e:humo' } } }
    stage('E2E flujo crítico') {
      when { expression { return params.EJECUTAR_FLUJO_CRITICO } }
      steps { dir('frontend') { sh 'npm run test:e2e:critico' } }
    }
  }
  post {
    always {
      archiveArtifacts artifacts: 'frontend/playwright-report/**, frontend/test-results/**', allowEmptyArchive: true
    }
  }
}
```

| Concepto | GitHub Actions | Jenkins |
|---|---|---|
| Definición | `.github/workflows/e2e.yml` (YAML) | `Jenkinsfile` (Groovy) |
| Disparador | `pull_request` / `push` / `workflow_dispatch` | Webhook de GitHub / *Build with Parameters* |
| Entorno | `runs-on: ubuntu-latest` + `playwright install --with-deps` | Agente Docker `mcr.microsoft.com/playwright` |
| Secretos | `secrets.*` del repositorio | `credentials()` del Credential Store |
| Evidencia | `actions/upload-artifact` | `archiveArtifacts` |
| Infraestructura | Gestionada por GitHub (minutos incluidos) | Servidor propio a mantener |

## 6. ¿Por qué Playwright y no Selenium?
- Espera automática a que los elementos estén listos → pruebas menos frágiles.
- Video, capturas y *trace* integrados, sin configuración extra.
- Mismo lenguaje del proyecto (TypeScript) y se instala con npm.
- Selectores por **rol accesible** (`getByRole`), igual que un usuario real.
