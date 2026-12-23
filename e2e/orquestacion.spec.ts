import { expect, test, type Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { abrirMf, prepararPortal } from './fixtures/portal.fixture';

test.beforeEach(async ({ page }) => prepararPortal(page));

test('el montaje recupera el foco del contenido al retirar el enlace de origen por teclado', async ({ page }) => {
  await page.goto('/');
  const sidebar = page.locator('app-sidebar');
  await sidebar.getByRole('button', { name: 'Gobierno de prueba', exact: true }).click();
  await sidebar.getByRole('link', { name: 'Planeación de prueba', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Aplicación de prueba', exact: true })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('main')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Ir a detalle desde el MF', exact: true })).toBeFocused();
});

test('el Shell conserva el foco que el MF asigna a su contenido después del montaje', async ({ page }) => {
  const fuente = readFileSync(resolve('e2e/fixtures/montar.mjs'), 'utf8');
  const conFoco = fuente.replace(
    'elemento.appendChild(raiz);',
    `elemento.appendChild(raiz);
    raiz.tabIndex = -1;
    const enfocar = () => {
      if (!raiz.isConnected) return;
      if (raiz.closest('[inert]')) requestAnimationFrame(enfocar);
      else raiz.focus();
    };
    requestAnimationFrame(enfocar);`,
  );
  expect(conFoco).not.toBe(fuente);
  await page.route('**/mf/planeacion/montar.mjs', (ruta) => ruta.fulfill({ contentType: 'text/javascript', body: conFoco }));
  await abrirMf(page);
  await expect(page.locator('.mf-montaje > section')).toBeFocused();
  await page.getByRole('button', { name: 'Cambiar tema desde el MF', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Cambiar tema desde el MF', exact: true })).toBeFocused();
});

test('Native Federation monta el MF y conserva la instancia con ruta, tema e historial', async ({ page }) => {
  const errores: string[] = [];
  page.on('pageerror', (error) => errores.push(error.message));
  await abrirMf(page);
  await page.getByRole('button', { name: 'Ir a detalle desde el MF' }).click();
  await expect(page).toHaveURL(/\/aplicaciones\/planeacion\/detalle\?estado=pendiente#resumen$/);
  await expect(page.getByTestId('contexto-mf')).toContainText('detalle?estado=pendiente#resumen');
  await page.getByRole('button', { name: 'Cambiar tema desde el MF' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-caos-theme', 'light');
  await expect(page.getByTestId('contexto-mf')).toContainText('light');
  const montajes = await page.evaluate(() => (window as typeof window & { __mfPrueba: { montajes: number } }).__mfPrueba.montajes);
  expect(montajes).toBe(1);
  await page.goBack();
  await expect(page.getByTestId('contexto-mf')).not.toContainText('detalle?');
  await page.goForward();
  await expect(page.getByTestId('contexto-mf')).toContainText('detalle?');
  await expect(page.getByRole('link', { name: 'Detalle del MF', exact: true })).toBeVisible();
  expect(errores).toEqual([]);
});

test('el modal del contrato resuelve la confirmación y el foco vuelve al MF', async ({ page }) => {
  await abrirMf(page);
  const solicitud = page.getByRole('button', { name: 'Solicitar confirmación' });
  await solicitud.click();
  await expect(page.getByRole('dialog', { name: 'Confirmación del MF' })).toBeVisible();
  await page.getByRole('button', { name: 'Continuar operación', exact: true }).click();
  await expect(page.getByTestId('resultado-modal')).toHaveText('confirmado');
  await expect(solicitud).toBeFocused();
});

test('al volver a Inicio se desmonta y se retira solo la contribución del MF', async ({ page }) => {
  await abrirMf(page);
  await expect(page.getByRole('link', { name: 'Resumen del MF', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Inicio', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Bienvenidos al Portal de Datos' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Resumen del MF', exact: true })).toHaveCount(0);
  const desmontajes = await page.evaluate(() => (window as typeof window & { __mfPrueba: { desmontajes: number } }).__mfPrueba.desmontajes);
  expect(desmontajes).toBe(1);
  await expect(page.locator('app-sidebar').getByRole('button', { name: 'Gobierno de prueba', exact: true })).toBeVisible();
});

test('enlace profundo y recarga montan la ruta interna correcta', async ({ page }) => {
  await page.goto('/aplicaciones/planeacion/detalle?estado=pendiente#resumen');
  await expect(page.getByRole('heading', { name: 'Aplicación de prueba' })).toBeVisible();
  await expect(page.getByTestId('contexto-mf')).toContainText('detalle?estado=pendiente#resumen');
  await page.reload();
  await expect(page.getByTestId('contexto-mf')).toContainText('detalle?estado=pendiente#resumen');
});

test('la carga es modal, conserva el foco y se cierra cuando termina la operación', async ({ page }, testInfo) => {
  let recibirSolicitud: (ruta: Route) => void = () => undefined;
  const solicitud = new Promise<Route>((resolver) => {
    recibirSolicitud = resolver;
  });
  await page.route('**/api/prueba/carga', (ruta) => recibirSolicitud(ruta));
  await abrirMf(page);
  const iniciar = page.getByRole('button', { name: 'Ejecutar carga de prueba', exact: true });
  await page.locator('.mf-montaje').evaluate((contenedor) => {
    const espacio = document.createElement('div');
    espacio.style.blockSize = '200vh';
    contenedor.appendChild(espacio);
  });
  await iniciar.click();
  const ruta = await solicitud;
  const carga = page.getByRole('dialog', { name: 'Cargando información', exact: true });
  const contenidoPortal = page.locator('app-root > div').filter({ has: page.locator('app-shell-layout') });
  await expect(carga).toBeVisible();
  await expect(carga).toBeFocused();
  await expect(contenidoPortal).toHaveAttribute('inert', '');
  await expect(carga.locator('svg')).toHaveClass(/lucide-loader/);
  await page.keyboard.press('Tab');
  await expect(carga).toBeFocused();
  await page.keyboard.press('Escape');
  await page.mouse.click(1, 1);
  await page.mouse.wheel(0, 600);
  await expect(page.locator('body')).toHaveCSS('overflow-y', 'hidden');
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await expect(carga).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath('carga-modal.png'),
    fullPage: false,
    animations: 'disabled',
  });

  await ruta.fulfill({ contentType: 'text/plain', body: 'completada' });
  await expect(carga).toHaveCount(0);
  await expect(page.getByTestId('resultado-carga')).toHaveText('completada');
  await expect(contenidoPortal).not.toHaveAttribute('inert');
  await expect(iniciar).toBeFocused();
});

test('una confirmación durante la carga permite responder y continuar sin superponer diálogos', async ({ page }) => {
  let recibirSolicitud: (ruta: Route) => void = () => undefined;
  const solicitud = new Promise<Route>((resolver) => {
    recibirSolicitud = resolver;
  });
  await page.route('**/api/prueba/carga', (ruta) => recibirSolicitud(ruta));
  await abrirMf(page);
  const iniciar = page.getByRole('button', { name: 'Confirmar durante carga', exact: true });
  await iniciar.click();
  await expect(page.getByRole('dialog', { name: 'Confirmación durante la carga' })).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Cargando información', exact: true })).toHaveCount(0);
  await expect(page.locator('[aria-modal="true"]')).toHaveCount(1);
  await page.getByRole('button', { name: 'Continuar carga', exact: true }).click();
  const ruta = await solicitud;
  await expect(page.getByRole('dialog', { name: 'Cargando información', exact: true })).toBeVisible();
  await expect(page.locator('[aria-modal="true"]')).toHaveCount(1);
  await ruta.fulfill({ contentType: 'text/plain', body: 'completada' });
  await expect(page.getByTestId('resultado-carga')).toHaveText('completada');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(iniciar).toBeFocused();
});
