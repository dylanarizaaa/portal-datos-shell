import { expect, test } from '@playwright/test';
import { prepararPortal } from './fixtures/portal.fixture';

test.beforeEach(async ({ page }) => prepararPortal(page));

test('Inicio conserva el layout, Próspero, perfil y el acceso a las aplicaciones', async ({ page }) => {
  const errores: string[] = [];
  page.on('pageerror', (error) => errores.push(error.message));
  let remotos = 0;
  page.on('request', (request) => {
    if (request.url().includes('/mf/')) remotos++;
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Bienvenidos al Portal de Datos' })).toBeVisible();
  await expect(page.getByRole('searchbox', { name: 'Buscar aplicación' })).toBeVisible();
  await page.getByRole('button', { name: 'Abrir menú de perfil' }).click();
  await expect(page.getByText('Los datos de tu perfil no están disponibles.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cerrar sesión', exact: true })).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(page.getByText('Los datos de tu perfil no están disponibles.', { exact: true })).not.toBeVisible();
  await page.getByRole('button', { name: 'Cambiar a tema claro' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-caos-theme', 'light');
  const fuente = await page.locator('body').evaluate((elemento) => getComputedStyle(elemento).fontFamily);
  expect(fuente).toContain('Prospero');
  const fuenteCargada = await page.evaluate(async () => {
    await document.fonts.ready;
    return document.fonts.check('400 16px Prospero');
  });
  expect(fuenteCargada).toBe(true);
  expect(remotos).toBe(0);
  expect(errores).toEqual([]);
});

test('la URL general desconocida reutiliza el estado compartido y permite volver a Inicio', async ({ page }) => {
  await page.goto('/ruta-que-no-existe');
  await expect(page.locator('app-ruta-no-encontrada app-estado-contenido')).toBeVisible();
  await page.getByRole('button', { name: 'Volver al inicio' }).click();
  await expect(page.getByRole('heading', { name: 'Bienvenidos al Portal de Datos' })).toBeVisible();
});

test('un MF deshabilitado no se descarga ni se muestra como acceso', async ({ page }) => {
  let solicitado = false;
  page.on('request', (request) => {
    if (request.url().includes('/mf/')) solicitado = true;
  });
  await page.goto('/aplicaciones/deshabilitado/detalle');
  await expect(page.getByRole('heading', { name: 'Aplicación no disponible' })).toBeVisible();
  expect(solicitado).toBe(false);
  await expect(page.getByRole('link', { name: 'MF deshabilitado', exact: true })).toHaveCount(0);
});

test('el sidebar móvil abre y cierra devolviendo el foco', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const abrir = page.getByRole('button', { name: 'Abrir menú de aplicaciones' });
  await abrir.click();
  await expect(abrir).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(abrir).toHaveAttribute('aria-expanded', 'false');
  await expect(abrir).toBeFocused();
});
