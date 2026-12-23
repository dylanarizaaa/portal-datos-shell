import { expect, test, type Locator, type Page } from '@playwright/test';
import { CATALOGO_JERARQUIA } from './fixtures/catalogo-jerarquia.fixture';
import { abrirMf, prepararCatalogo, prepararPortal, RUTA_CATALOGO_API } from './fixtures/portal.fixture';

import { apariencia, estabilizar } from './fixtures/estilos.fixture';

/** Selecciona el tema desde el menú y espera a que CAOS lo aplique al documento. */
async function tema(page: Page, valor: 'claro' | 'oscuro'): Promise<void> {
  const boton = page.locator('app-sidebar').getByRole('button', { name: `Cambiar a tema ${valor}`, exact: true });
  if (await boton.count()) await boton.click();
  await expect(page.locator('html')).toHaveAttribute('data-caos-theme', valor === 'claro' ? 'light' : 'dark');
}
/** Mide el contraste del texto sobre el fondo efectivo una vez terminadas las transiciones. */
async function textoLegible(control: Locator): Promise<void> {
  await estabilizar(control);
  expect((await apariencia(control)).contraste).toBeGreaterThanOrEqual(4.5);
}
/** Verifica que el regreso conserve el subrayado y el contraste sin adquirir fondo ni sombra al pasar el puntero. */
async function retornoComoEnlace(control: Locator): Promise<void> {
  await control.hover();
  await estabilizar(control);
  const estado = await apariencia(control);
  expect(estado.alfa).toBe(0);
  expect(estado.sombra).toBe('none');
  expect(estado.contraste).toBeGreaterThanOrEqual(4.5);
  await expect(control.locator('span')).toHaveCSS('text-decoration-line', 'underline');
}

test('los CTA cambian fondo y texto juntos y los regresos mantienen apariencia de enlace', async ({ page }, testInfo) => {
  await prepararPortal(page);
  for (const valor of ['claro', 'oscuro'] as const) {
    await page.goto('/');
    await expect(page.locator('main .card-gobierno')).toBeVisible();
    await tema(page, valor);
    const tarjeta = page.locator('main .card-gobierno'),
      accion = tarjeta.locator('.esquina');
    await textoLegible(accion);
    const antes = await apariencia(accion);
    await tarjeta.hover();
    await textoLegible(accion);
    expect((await apariencia(accion)).fondo).not.toBe(antes.fondo);
    await page.screenshot({
      path: testInfo.outputPath(`hover-gobiernos-${valor}.png`),
      animations: 'disabled',
    });
    await page.locator('main .texto-bienvenida a').click();
    const inicio = page.locator('main').getByRole('link', { name: 'Volver al inicio', exact: true });
    await retornoComoEnlace(inicio);
    await page.locator('app-sidebar').getByRole('button', { name: 'Gobierno de prueba', exact: true }).click();
    await retornoComoEnlace(page.locator('app-sidebar .volver-nivel'));
    const campana = page.locator('#campana-notificaciones');
    await campana.hover();
    await estabilizar(campana);
    expect((await apariencia(campana)).contraste).toBeGreaterThanOrEqual(3);
    const perfil = page.getByRole('button', { name: 'Abrir menú de perfil', exact: true });
    await perfil.hover();
    expect((await apariencia(perfil.locator('.avatar'))).contraste).toBeGreaterThanOrEqual(3);
    await perfil.click();
    const cerrar = page.getByRole('button', { name: 'Cerrar sesión', exact: true });
    await expect(cerrar).toBeEnabled();
    await textoLegible(cerrar);
    await cerrar.hover();
    await textoLegible(cerrar);
    await page.keyboard.press('Escape');
  }
  await page.goto('/catalogo/pruebas');
  await page.locator('main .volver').focus();
  await expect(page.locator('main .volver')).toHaveCSS('outline-style', 'solid');
});

test('los modales y los estados compartidos mantienen contraste en hover y pulsación', async ({ page }, testInfo) => {
  await prepararPortal(page);
  for (const valor of ['claro', 'oscuro'] as const) {
    await abrirMf(page);
    await tema(page, valor);
    await page.getByRole('button', { name: 'Solicitar confirmación', exact: true }).click();
    const modal = page.getByRole('dialog', { name: 'Confirmación del MF', exact: true });
    for (const clase of ['.principal', '.secundario']) {
      const control = modal.locator(clase);
      await textoLegible(control);
      await control.hover();
      await textoLegible(control);
      await page.mouse.down();
      await textoLegible(control);
      await page.mouse.move(0, 0);
      await page.mouse.up();
    }
    await modal.locator('.principal').hover();
    await estabilizar(modal.locator('.principal'));
    await page.screenshot({
      path: testInfo.outputPath(`hover-modal-${valor}.png`),
      animations: 'disabled',
    });
    await page.keyboard.press('Escape');
    await page.route(RUTA_CATALOGO_API, (ruta) => ruta.fulfill({ status: 500, body: 'No disponible' }));
    await page.goto('/');
    await expect(page.locator('main app-estado-contenido')).toBeVisible();
    await tema(page, valor);
    const reintentar = page.getByRole('button', { name: 'Reintentar', exact: true });
    await textoLegible(reintentar);
    await reintentar.hover();
    await textoLegible(reintentar);
    await page.unroute(RUTA_CATALOGO_API);
    await prepararPortal(page);
  }
});

test('el regreso del frente es un enlace sin relleno en claro, oscuro y móvil táctil', async ({ page, browser, baseURL }) => {
  await prepararCatalogo(page, CATALOGO_JERARQUIA);
  for (const valor of ['claro', 'oscuro'] as const) {
    await page.goto('/catalogo/productos-de-datos');
    const volver = page.locator('main .volver');
    await expect(volver).toBeVisible();
    await tema(page, valor);
    await retornoComoEnlace(volver);
  }
  const contexto = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  try {
    const movil = await contexto.newPage();
    await prepararPortal(movil);
    await movil.goto('/');
    await movil.locator('main .texto-bienvenida a').tap();
    const volver = movil.locator('main .volver');
    await expect(volver).toBeVisible();
    expect((await apariencia(volver)).alfa).toBe(0);
    const caja = await volver.boundingBox();
    expect(caja!.height).toBeGreaterThanOrEqual(44);
    await volver.tap();
    await expect(movil.locator('main .card-gobierno')).toBeVisible();
  } finally {
    await contexto.close();
  }
});
