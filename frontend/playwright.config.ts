import { defineConfig, devices } from '@playwright/test';

// Pruebas E2E de Citamed (T3.6 - ACM-26, Tema Grupo 4: Selenium / Playwright).
//
// Dos suites:
//  - "humo": corre SIEMPRE (local y CI) contra el frontend en modo datos de prueba (VITE_USE_MOCKS=true).
//  - "flujo-critico": Bloqueo Preventivo de stock contra el backend REAL. Requiere E2E_BASE_URL
//    (frontend conectado a la API) y E2E_PASSWORD; si faltan, la suite se omite (skip) en vez de fallar.
//
// Evidencia: cada prueba graba VIDEO y CAPTURA en test-results/ y genera un reporte HTML en playwright-report/.

const BASE_URL_EXTERNA = process.env.E2E_BASE_URL; // ej. https://citamed.me o http://localhost:5173
const PUERTO_LOCAL = 5175;

export default defineConfig({
  testDir: './e2e',
  // El flujo crítico comparte stock en la BD: se ejecuta en serie para que una prueba no afecte a otra.
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  forbidOnly: Boolean(process.env.CI),
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: BASE_URL_EXTERNA ?? `http://localhost:${PUERTO_LOCAL}`,
    locale: 'es-EC',
    timezoneId: 'America/Guayaquil', // mismas fechas/horas que verá la recepción
    viewport: { width: 1280, height: 800 },
    video: 'on',
    screenshot: 'on',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'humo', testMatch: /humo\.spec\.ts/, use: { ...devices['Desktop Chrome'] } },
    { name: 'flujo-critico', testMatch: /flujo-critico-stock\.spec\.ts/, use: { ...devices['Desktop Chrome'] } },
  ],
  // Si no se apunta a un entorno externo, se levanta Vite en modo datos de prueba.
  webServer: BASE_URL_EXTERNA
    ? undefined
    : {
        command: `npm run dev -- --port ${PUERTO_LOCAL} --strictPort`,
        url: `http://localhost:${PUERTO_LOCAL}`,
        reuseExistingServer: !process.env.CI,
        env: { VITE_USE_MOCKS: 'true' },
        timeout: 120_000,
      },
});
