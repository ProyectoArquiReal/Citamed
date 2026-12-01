import { expect, test, type Page } from '@playwright/test';

// FLUJO CRÍTICO DE STOCK — Regla de Bloqueo Preventivo (Tema Grupo 4, ACM-26).
//
//   Login → Reserva con la ÚLTIMA unidad en stock → Bloqueo en segundo intento (409)
//         → Cancelación del primer turno → Validación de liberación de stock.
//
// El segundo intento se prueba en las DOS barreras:
//   a) Servidor: otra recepcionista ya tenía el formulario lleno cuando se fue la última unidad → 409.
//   b) Pantalla: quien entra después ve "Stock insuficiente" y no puede avanzar.
//
// Corre contra el backend REAL (necesita ACM-19: inventario en 2 fases con SELECT ... FOR UPDATE).
// Precondición: cargar e2e/fixtures/ultima-unidad.sql (deja 1 sola unidad del insumo de prueba
// y una receta que consume exactamente 1). Variables:
//   E2E_BASE_URL  frontend conectado a la API (ej. https://citamed.me)
//   E2E_EMAIL     usuario RECEPCIONISTA (por defecto el del seed)
//   E2E_PASSWORD  su contraseña (nunca se escribe en el código)

const EMAIL = process.env.E2E_EMAIL ?? 'recepcion@sonrisaintegral.ec';
const PASSWORD = process.env.E2E_PASSWORD;
const SERVICIO = process.env.E2E_SERVICIO ?? 'Endodoncia Unirradicular';
const INSUMO = process.env.E2E_INSUMO ?? 'E2E Kit de endodoncia (última unidad)';

test.skip(
  !process.env.E2E_BASE_URL || !PASSWORD,
  'Requiere backend real: define E2E_BASE_URL y E2E_PASSWORD (ver docs/PRUEBAS_E2E.md).',
);

// Mismo cálculo que /agendar: el primer día ofrecido es "mañana" (hora local del navegador = Guayaquil).
function manana(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function disponibleReal(page: Page): Promise<number> {
  await page.goto('/inventario');
  const celda = page.getByRole('row').filter({ hasText: INSUMO }).locator('[data-campo="disponible"]');
  await expect(celda).toBeVisible();
  return Number(await celda.innerText());
}

// Título de la tarjeta que aparece solo cuando la reserva se guardó (ACM-9). En un único lugar a propósito.
const comprobante = (page: Page) => page.getByText('Comprobante de cita', { exact: true });

// Recorre /agendar (ACM-8 / ACM-23: Servicio -> Paciente -> Agenda) y se detiene justo antes de confirmar.
async function llenarReserva(page: Page, paciente: string, especialista: number, franja: number) {
  await page.goto('/agendar');
  await page.getByRole('button', { name: new RegExp(SERVICIO) }).click();
  await page.getByRole('button', { name: 'Continuar: datos del paciente' }).click();
  await page.locator('#pacienteNombre').fill(paciente);
  await page.locator('#pacienteTelefono').fill('+593990000000');
  await page.getByRole('button', { name: 'Continuar: elegir fecha y especialista' }).click();
  await page.getByRole('button', { name: /^\d{2}\/\d{2}\/\d{4}$/ }).first().click(); // mañana
  await page.locator('section button:has(p.font-medium)').nth(especialista).click(); // tarjetas de especialista
  await page.getByRole('button', { name: /^\d{2}:\d{2}$/ }).nth(franja).click();
}

const confirmar = (page: Page) => page.getByRole('button', { name: 'Confirmar cita' }).click();

const respuestaReserva = (page: Page) =>
  page.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith('/api/citas'));

test('Bloqueo Preventivo: última unidad, segundo intento bloqueado y liberación al cancelar', async ({ page, context }) => {
  const sufijo = Date.now().toString().slice(-5);
  const paciente1 = `E2E Paciente Uno ${sufijo}`;
  const paciente2 = `E2E Paciente Dos ${sufijo}`;

  // Un solo login para toda la prueba: el backend aplica rate-limit en /auth/login (Redis).
  await test.step('1. Login como recepcionista', async () => {
    await page.goto('/login');
    await page.locator('#email').fill(EMAIL);
    await page.locator('#password').fill(PASSWORD!);
    await page.getByRole('button', { name: /Iniciar sesión/i }).click();
    await expect(page).toHaveURL(/\/agenda$/);
  });

  let inicial = 0;
  await test.step('Precondición: queda exactamente la última unidad', async () => {
    inicial = await disponibleReal(page);
    expect(inicial, 'Cargar e2e/fixtures/ultima-unidad.sql antes de ejecutar').toBe(1);
  });

  // Segunda recepcionista (misma sesión, otra pestaña): llena su formulario mientras aún hay stock.
  // Usa otro especialista y horario para que el 409 sea por STOCK y no por solapamiento.
  const segunda = await context.newPage();
  await test.step('Precondición: otra recepcionista tiene el formulario listo', async () => {
    await llenarReserva(segunda, paciente2, 1, 1);
  });

  await test.step('2. Reserva con la última unidad → 201 y stock comprometido', async () => {
    await page.bringToFront();
    await llenarReserva(page, paciente1, 0, 0);
    const respuesta = respuestaReserva(page);
    await confirmar(page);
    expect((await respuesta).status()).toBe(201);
    await expect(comprobante(page)).toBeVisible();
    expect(await disponibleReal(page)).toBe(0);
    await expect(page.getByRole('row').filter({ hasText: INSUMO })).toContainText('Reposición requerida');
  });

  await test.step('3a. Segundo intento simultáneo → el servidor responde 409 STOCK_INSUFICIENTE', async () => {
    await segunda.bringToFront();
    const respuesta = respuestaReserva(segunda);
    await confirmar(segunda);
    const rechazada = await respuesta;
    expect(rechazada.status()).toBe(409);
    expect(JSON.stringify(await rechazada.json())).toContain('STOCK_INSUFICIENTE');
    await expect(segunda.getByRole('alert')).toBeVisible();
    await expect(comprobante(segunda)).toHaveCount(0);
    await segunda.close();
    await page.bringToFront();
    expect(await disponibleReal(page)).toBe(0);
  });

  await test.step('3b. Intento posterior → la pantalla lo bloquea antes de enviar', async () => {
    await page.goto('/agendar');
    const tarjeta = page.getByRole('button', { name: new RegExp(SERVICIO) });
    await expect(tarjeta).toContainText('Stock insuficiente');
    await tarjeta.click();
    await expect(page.getByRole('button', { name: 'Continuar: datos del paciente' })).toBeDisabled();
  });

  await test.step('4. Cancelación del primer turno en /agenda', async () => {
    await page.goto('/agenda');
    await page.getByLabel('Fecha de la agenda').fill(manana());
    const fila = page.getByRole('row').filter({ hasText: paciente1 });
    page.once('dialog', (dialogo) => dialogo.accept());
    await fila.getByRole('button', { name: 'Cancelar' }).click();
    await expect(fila).toContainText('Cancelada');
  });

  await test.step('5. Validación de liberación de stock', async () => {
    expect(await disponibleReal(page)).toBe(inicial);
  });
});
