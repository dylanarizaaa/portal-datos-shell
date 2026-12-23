import { expect, test } from '@playwright/test';
import { CATALOGO_JERARQUIA } from './fixtures/catalogo-jerarquia.fixture';
import { prepararCatalogo } from './fixtures/portal.fixture';

test('el catálogo ficticio servido por la API controlada carga sin remotos anticipados en ambos temas y móvil', async ({
  page,
}, testInfo) => {
  test.setTimeout(60_000);
  await prepararCatalogo(page, CATALOGO_JERARQUIA);
  const errores: string[] = [];
  const remotos: string[] = [];
  page.on('pageerror', (error) => errores.push(error.message));
  page.on('request', (request) => {
    if (request.url().includes('/mf/')) remotos.push(request.url());
  });

  await page.goto('/');
  const sidebar = page.locator('app-sidebar');
  await expect(page.getByRole('heading', { name: 'Bienvenidos al Portal de Datos' })).toBeVisible({
    timeout: 30_000,
  });
  await expect(sidebar.getByRole('button', { name: 'Gobierno de Procesos', exact: true })).toBeVisible();
  await expect(sidebar.getByRole('button', { name: 'Gobierno de Datos', exact: true })).toBeVisible();
  await expect(sidebar.getByRole('button', { name: 'Gobierno TI', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Abrir notificaciones, ninguna sin leer' })).toBeEnabled();
  await sidebar.getByRole('button', { name: 'Gobierno de Procesos', exact: true }).click();
  await sidebar.getByRole('button', { name: 'Frentes de gestión de proyectos', exact: true }).click();
  await expect(sidebar.getByRole('link', { name: 'Planeación', exact: true })).toHaveAttribute('href', '/aplicaciones/planeacion');
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  await page.screenshot({
    path: testInfo.outputPath('inicio-oscuro.png'),
    fullPage: true,
    animations: 'disabled',
  });

  await page.getByRole('button', { name: 'Cambiar a tema claro' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-caos-theme', 'light');
  await page.screenshot({
    path: testInfo.outputPath('inicio-claro.png'),
    fullPage: true,
    animations: 'disabled',
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Abrir menú de aplicaciones' }).click();
  await expect(sidebar.getByRole('link', { name: 'Planeación', exact: true })).toBeVisible();
  await expect(page.locator('app-sidebar')).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)');
  await page.screenshot({
    path: testInfo.outputPath('inicio-movil.png'),
    fullPage: true,
    animations: 'disabled',
  });
  expect(remotos).toEqual([]);
  expect(errores).toEqual([]);
});
