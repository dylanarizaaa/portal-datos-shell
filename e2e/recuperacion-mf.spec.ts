import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { prepararCatalogo, prepararPortal } from './fixtures/portal.fixture';

/** El remoto sano y los errores atraviesan el runtime y el validador reales del Shell. */
async function prepararRecuperacion(page: Page): Promise<void> {
  await prepararPortal(page);
  await prepararCatalogo(page, [
    {
      id: 'pruebas',
      tipo: 'catalogo',
      activo: true,
      etiqueta: 'Gobierno de prueba',
      descripcion: 'Recuperación del catálogo',
      icono: 'network',
      hijos: [
        {
          id: 'fallido',
          tipo: 'microfrontend',
          activo: true,
          etiqueta: 'Aplicación con error',
          descripcion: 'Caso de error',
          icono: 'file',
          url: '/mf/fallido/remoteEntry.json',
        },
        {
          id: 'planeacion',
          tipo: 'microfrontend',
          activo: true,
          etiqueta: 'Planeación de prueba',
          descripcion: 'Aplicación disponible',
          icono: 'file',
          url: '/mf/planeacion/remoteEntry.json',
        },
      ],
    },
  ]);
}

for (const fallo of ['descarga', 'menu-invalido', 'montaje-invalido'] as const) {
  test(`el error de ${fallo} conserva el catálogo al entrar, recargar, reintentar y volver desde otro MF`, async ({ page }, testInfo) => {
    await prepararRecuperacion(page);
    const errores: string[] = [];
    page.on('pageerror', (error) => errores.push(error.message));
    await page.route('**/mf/fallido/remoteEntry.json', (ruta) =>
      fallo === 'descarga'
        ? ruta.fulfill({ status: 404, body: 'No disponible' })
        : ruta.fulfill({
            json: {
              name: 'fallido',
              exposes: [{ key: './montar', outFileName: 'montar.mjs' }],
              shared: [],
            },
          }),
    );
    await page.route('**/mf/fallido/montar.mjs', (ruta) =>
      ruta.fulfill({
        contentType: 'text/javascript',
        body:
          fallo === 'menu-invalido'
            ? 'export const menu = [{ etiqueta: "Destino rechazado", ruta: "https://externo.test" }]; export async function montar() { throw new Error("No debe montar"); }'
            : 'export const menu = [{ etiqueta: "Menú provisional", ruta: "" }]; export async function montar() { return {}; }',
      }),
    );
    const sidebar = page.locator('app-sidebar');
    const error = page.getByRole('heading', {
      name: 'No pudimos abrir Aplicación con error',
      exact: true,
    });
    const accesoSano = sidebar.getByRole('link', { name: 'Planeación de prueba', exact: true });
    await page.goto('/');
    await sidebar.getByRole('button', { name: 'Gobierno de prueba', exact: true }).click();
    await sidebar.getByRole('link', { name: 'Aplicación con error', exact: true }).click();
    await expect(error).toBeVisible();
    await expect(accesoSano).toBeVisible();
    await expect(sidebar.getByText('Destino rechazado', { exact: true })).toHaveCount(0);
    await expect(sidebar.getByText('Menú provisional', { exact: true })).toHaveCount(0);
    await page.screenshot({
      path: testInfo.outputPath(`catalogo-tras-${fallo}.png`),
      animations: 'disabled',
    });
    await page.reload();
    await expect(error).toBeVisible();
    await expect(accesoSano).toBeVisible();
    await page.getByRole('button', { name: 'Reintentar', exact: true }).click();
    await expect(error).toBeVisible();
    await expect(accesoSano).toBeVisible();
    await accesoSano.click();
    await expect(page.getByRole('heading', { name: 'Aplicación de prueba', exact: true })).toBeVisible();
    await expect(sidebar.getByRole('link', { name: 'Resumen del MF', exact: true })).toBeVisible();
    await expect(sidebar.getByRole('link', { name: 'Aplicación con error', exact: true })).toHaveCount(0);
    await page.goBack();
    await expect(error).toBeVisible();
    await expect(accesoSano).toBeVisible();
    await expect(sidebar.getByRole('link', { name: 'Resumen del MF', exact: true })).toHaveCount(0);
    expect(errores).toEqual([]);
  });
}

test('un reintento de descarga exitoso sustituye el catálogo por el menú aceptado sin cambiar la URL', async ({ page }) => {
  await prepararPortal(page);
  let disponible = false;
  await page.route('**/mf/planeacion/remoteEntry.json', (ruta) =>
    disponible
      ? ruta.fulfill({
          json: {
            name: 'planeacion',
            exposes: [{ key: './montar', outFileName: 'montar.mjs' }],
            shared: [],
          },
        })
      : ruta.fulfill({ status: 404, body: 'No disponible' }),
  );
  await page.goto('/aplicaciones/planeacion/detalle');
  await expect(page.getByRole('heading', { name: 'No pudimos abrir Planeación de prueba', exact: true })).toBeVisible();
  const sidebar = page.locator('app-sidebar');
  await expect(sidebar.getByRole('link', { name: 'Planeación de prueba', exact: true })).toBeVisible();
  disponible = true;
  await page.getByRole('button', { name: 'Reintentar', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Aplicación de prueba', exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/aplicaciones\/planeacion\/detalle$/);
  await expect(sidebar.getByRole('link', { name: 'Detalle del MF', exact: true })).toHaveAttribute('aria-current', 'page');
});

test('después de fallar una actualización el acceso del catálogo abre el MF desde su base sin conservar la URL fallida', async ({
  page,
}) => {
  await prepararPortal(page);
  const fuente = readFileSync(resolve('e2e/fixtures/montar.mjs'), 'utf8');
  const conFallo = fuente
    .replace('actualizar(nuevo) {', 'actualizar(nuevo) { if (nuevo.rutaActual.includes("fallar=1")) throw new Error("Fallo controlado");')
    .replace('detalle?estado=pendiente#resumen', 'detalle?fallar=1');
  expect(conFallo).not.toBe(fuente);
  await page.route('**/mf/planeacion/montar.mjs', (ruta) => ruta.fulfill({ contentType: 'text/javascript', body: conFallo }));
  await page.goto('/aplicaciones/planeacion');
  await expect(page.getByRole('heading', { name: 'Aplicación de prueba', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Ir a detalle desde el MF', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'No pudimos abrir Planeación de prueba', exact: true })).toBeVisible();
  const aside = page.locator('app-sidebar'),
    acceso = aside.getByRole('link', { name: 'Planeación de prueba', exact: true });
  await expect(acceso).toHaveAttribute('href', '/aplicaciones/planeacion');
  await acceso.click();
  await expect(page).toHaveURL(/\/aplicaciones\/planeacion$/);
  await expect(page.getByRole('heading', { name: 'Aplicación de prueba', exact: true })).toBeVisible();
  await expect(aside.getByRole('link', { name: 'Resumen del MF', exact: true })).toHaveAttribute('aria-current', 'page');
});
