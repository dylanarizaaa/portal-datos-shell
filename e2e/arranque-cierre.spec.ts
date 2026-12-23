import { expect, test } from '@playwright/test';
import { prepararPortal, prepararSesion, RUTA_CATALOGO_API } from './fixtures/portal.fixture';

for (const ancho of [1440, 390]) {
  test(`delega el cierre a Kong por POST sin depender de un nombre de perfil, ancho ${ancho}`, async ({ page, baseURL }) => {
    await page.setViewportSize({ width: ancho, height: 900 });
    await prepararPortal(page);
    const destino = new URL('/datos/auth/salir', baseURL).href;
    const metodos: string[] = [];
    await page.route(destino, async (ruta) => {
      metodos.push(ruta.request().method());
      await ruta.fulfill({ contentType: 'text/html', body: '<h1>Cierre recibido por Kong de prueba</h1>' });
    });
    await page.goto('/inicio');
    await page.getByRole('button', { name: 'Abrir menú de perfil', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Tu cuenta', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click();
    await expect(page).toHaveURL(destino);
    await expect(page.getByRole('heading', { name: 'Cierre recibido por Kong de prueba' })).toBeVisible();
    expect(metodos).toEqual(['POST']);
  });

  test(`presenta el fallo de arranque sin Angular y permite recargar, ancho ${ancho}`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: ancho, height: 900 });
    await prepararPortal(page);
    let fallar = true;
    await page.route('**/remoteEntry.json', async (ruta) => {
      if (new URL(ruta.request().url()).pathname === '/remoteEntry.json' && fallar) {
        fallar = false;
        await ruta.abort();
      } else {
        await ruta.fallback();
      }
    });
    await page.goto('/inicio');
    const estado = page.locator('#fallo-arranque');
    await expect(estado).toBeVisible();
    await expect(page.getByRole('heading', { name: 'No pudimos iniciar DATOS', exact: true })).toBeVisible();
    await expect(page.locator('app-root')).toHaveCount(0);
    for (const tema of ['light', 'dark']) {
      await page.locator('html').evaluate((elemento, valor) => elemento.setAttribute('data-caos-theme', valor), tema);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.screenshot({ path: testInfo.outputPath(`fallo-arranque-${ancho}-${tema}.png`), animations: 'disabled' });
    }
    await page.getByRole('button', { name: 'Recargar', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Bienvenidos al Portal de Datos', exact: true })).toBeVisible();
    await expect(estado).toBeHidden();
  });
}

test('solo Inicio presenta el fallo del catálogo y el reintento recupera la navegación', async ({ page }) => {
  await prepararSesion(page);
  let consultas = 0;
  page.on('request', (solicitud) => {
    if (solicitud.url() === RUTA_CATALOGO_API) consultas++;
  });
  await page.route(RUTA_CATALOGO_API, (ruta) =>
    ruta.fulfill({
      status: 503,
      headers: { 'access-control-allow-origin': '*' },
      json: { exitoso: false, codigoError: 'menu.no_disponible' },
    }),
  );
  await page.goto('/inicio');
  await expect(page.getByRole('heading', { name: 'No pudimos cargar las aplicaciones', level: 1 })).toBeVisible();
  await expect(page.locator('app-bienvenida-inicio, app-sidebar app-estado-contenido')).toHaveCount(0);
  await expect(page.locator('app-sidebar nav > *')).toHaveCount(1);
  expect(consultas).toBe(1);
  await prepararPortal(page);
  await page.getByRole('button', { name: 'Reintentar', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Bienvenidos al Portal de Datos', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reintentar', exact: true })).toHaveCount(0);
  await expect(page.locator('app-sidebar').getByRole('button', { name: 'Gobierno de prueba' })).toBeVisible();
  expect(consultas).toBe(2);
});
