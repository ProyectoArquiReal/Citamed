import { expect, test, type Page } from '@playwright/test';

// Suite de HUMO (smoke) — corre sin backend, con los datos de prueba del contrato.
// Verifica que las 3 pantallas operativas cargan y que sus acciones principales responden en UI:
// login por rol → /agenda (Completar/Cancelar) → /inventario (reposición y permisos).

async function entrarComo(page: Page, rol: 'Recepción' | 'Bodega') {
  await page.goto('/login');
  await page.evaluate(() => localStorage.clear());
  await page.getByRole('button', { name: `Entrar como ${rol}` }).click();
}

test.describe('Humo — navegación y acciones en UI', () => {
  test('Recepción entra a /agenda y ve el tablero del día', async ({ page }) => {
    await entrarComo(page, 'Recepción');
    await expect(page).toHaveURL(/\/agenda$/);
    await expect(page.getByRole('heading', { name: 'Agenda del día' })).toBeVisible();
    await expect(page.getByRole('row').filter({ hasText: 'Jorge Paredes' })).toBeVisible();
  });

  test('Completar una cita la actualiza sin recargar', async ({ page }) => {
    await entrarComo(page, 'Recepción');
    const fila = page.getByRole('row').filter({ hasText: 'Jorge Paredes' });
    await fila.getByRole('button', { name: 'Completar' }).click();
    await expect(page.getByRole('status')).toContainText('marcada como completada');
    await expect(fila).toContainText('Completada');
    await expect(fila).toContainText('Sin acciones'); // estado terminal
  });

  test('Cancelar pide confirmación y deja la cita cancelada', async ({ page }) => {
    await entrarComo(page, 'Recepción');
    page.once('dialog', (dialogo) => dialogo.accept()); // window.confirm("¿Cancelar la cita…?")
    const fila = page.getByRole('row').filter({ hasText: 'Luis Andrade' });
    await fila.getByRole('button', { name: 'Cancelar' }).click();
    await expect(fila).toContainText('Cancelada');
  });

  test('Bodega repone un insumo en rojo y el semáforo pasa a verde', async ({ page }) => {
    await entrarComo(page, 'Bodega');
    await expect(page).toHaveURL(/\/inventario$/);

    const fila = page.getByRole('row').filter({ hasText: 'Cartucho de anestesia' });
    await expect(fila).toContainText('Reposición requerida');
    await fila.getByRole('button', { name: 'Reponer' }).click();

    const modal = page.getByRole('dialog', { name: 'Registrar reposición' });
    await modal.getByLabel('Cantidad recibida').fill('10');
    await modal.getByRole('button', { name: 'Guardar reposición' }).click();

    await expect(modal).toBeHidden();
    await expect(fila).toContainText('Suficiente');
    await expect(fila.locator('[data-campo="disponible"]')).toHaveText('12');
  });

  test('Recepción ve /inventario en modo consulta (sin reponer)', async ({ page }) => {
    await entrarComo(page, 'Recepción');
    await page.getByRole('link', { name: 'Inventario' }).first().click();
    await expect(page.getByText('Modo consulta')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Reponer' })).toHaveCount(0);
  });
});
