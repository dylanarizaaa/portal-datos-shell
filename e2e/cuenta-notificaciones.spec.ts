import { expect, test, type Locator, type Page } from '@playwright/test';
import { abrirMf, prepararPortal, prepararSesion } from './fixtures/portal.fixture';
import { apariencia } from './fixtures/estilos.fixture';

const niveles = [/Información\. Sin leer$/, /Éxito\. Sin leer$/, /Advertencia\. Sin leer$/, /Error\. Sin leer$/];

/** Cambia el tema desde los controles del portal y gestiona la apertura del menú en móvil. */
async function cambiarTema(page: Page, tema: 'claro' | 'oscuro'): Promise<void> {
  if ((await page.locator('html').getAttribute('data-caos-theme')) === (tema === 'claro' ? 'light' : 'dark')) return;
  const movil = page.viewportSize()!.width < 768;
  if (movil) await page.getByRole('button', { name: 'Abrir menú de aplicaciones', exact: true }).click();
  await page
    .locator('app-sidebar')
    .getByRole('button', { name: `Cambiar a tema ${tema}`, exact: true })
    .click();
  if (movil) await page.locator('app-sidebar').getByRole('button', { name: 'Cerrar menú de aplicaciones', exact: true }).click();
}
/** Comprueba que ninguno de los cuatro bordes del panel quede fuera de la ventana. */
async function dentroDePantalla(panel: Locator, page: Page): Promise<void> {
  const caja = await panel.boundingBox(),
    vista = page.viewportSize()!;
  expect(caja).not.toBeNull();
  expect(caja!.x).toBeGreaterThanOrEqual(0);
  expect(caja!.y).toBeGreaterThanOrEqual(0);
  expect(caja!.x + caja!.width).toBeLessThanOrEqual(vista.width);
  expect(caja!.y + caja!.height).toBeLessThanOrEqual(vista.height);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

test('el perfil compacto centra la identidad y conserva el área táctil para cerrar sesión', async ({ page }, testInfo) => {
  const datos = {
    id: 'usuario-prueba',
    nombre: 'Julia Sofía Quintero Muñoz',
    correo: 'julia.sofia.quintero.munoz@operaciones.empresa-ejemplo.test',
  };
  await prepararPortal(page);
  await prepararSesion(page, datos);
  await page.goto('/');
  const abrir = page.getByRole('button', { name: 'Abrir menú de perfil', exact: true });
  const cerrar = page.getByRole('button', { name: 'Cerrar menú de perfil', exact: true });
  const cuenta = page.getByRole('region', { name: 'Información de perfil' });
  await expect(abrir.locator('.avatar')).toHaveText('JS');
  const nombreCorto = abrir.locator('.nombre-corto');
  await expect(nombreCorto).toHaveText('Julia');
  for (const ancho of [1440, 740, 390, 320]) {
    await page.setViewportSize({ width: ancho, height: ancho < 768 ? 844 : 900 });
    if (ancho < 768) {
      await expect(nombreCorto).toBeHidden();
      await expect(abrir).toHaveCSS('height', '44px');
    } else await expect(nombreCorto).toBeVisible();
    for (const tema of ['claro', 'oscuro'] as const) {
      await cambiarTema(page, tema);
      await abrir.click();
      await expect(cerrar).toHaveAttribute('aria-expanded', 'true');
      const nombre = cuenta.getByRole('heading', { name: datos.nombre });
      const correo = cuenta.getByText(datos.correo);
      await expect(nombre).toBeVisible();
      await expect(correo).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await dentroDePantalla(cuenta, page);
      expect(await cuenta.evaluate((panel) => panel.scrollWidth <= panel.clientWidth)).toBe(true);
      const avatar = cuenta.getByText('JS', { exact: true });
      const salir = cuenta.getByRole('button', { name: 'Cerrar sesión', exact: true });
      const panel = (await cuenta.boundingBox())!;
      expect(panel.width).toBeLessThanOrEqual(288);
      if (ancho >= 768) {
        // El correo puede saltar de línea en la arroba según las métricas de la fuente.
        const altoLinea = await correo.evaluate((texto) => parseFloat(getComputedStyle(texto).lineHeight));
        const lineasCorreo = Math.round((await correo.boundingBox())!.height / altoLinea);
        expect(lineasCorreo).toBeLessThanOrEqual(2);
        expect(panel.height).toBeLessThanOrEqual(176 + (lineasCorreo - 1) * altoLinea);
      } else expect((await salir.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      for (const elemento of [avatar, nombre, correo, salir]) {
        const caja = (await elemento.boundingBox())!;
        expect(caja.x + caja.width / 2).toBeCloseTo(panel.x + panel.width / 2, 0);
        expect((await apariencia(elemento)).contraste).toBeGreaterThanOrEqual(4.5);
      }
      await cuenta.screenshot({ path: testInfo.outputPath(`cuenta-${tema}-${ancho}.png`), animations: 'disabled' });
      await cerrar.click();
      await expect(cuenta).toHaveCount(0);
      await expect(abrir).toBeFocused();
    }
  }
});

test('perfil y notificaciones se adaptan a ambos temas y móvil conservando lectura y contrato', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await prepararPortal(page);
  const errores: string[] = [];
  page.on('pageerror', (e) => errores.push(e.message));
  for (const ancho of [1440, 390, 320])
    for (const tema of ['claro', 'oscuro'] as const) {
      await page.setViewportSize({ width: ancho, height: ancho < 768 ? 844 : 900 });
      await abrirMf(page);
      await cambiarTema(page, tema);
      const perfil = page.getByRole('button', { name: 'Abrir menú de perfil', exact: true });
      await perfil.click();
      const cuenta = page.getByRole('region', { name: 'Información de perfil', exact: true });
      await expect(cuenta).toBeVisible();
      await expect(cuenta.getByRole('heading', { name: 'Tu cuenta', exact: true })).toBeVisible();
      await expect(cuenta.getByText('Los datos de tu perfil no están disponibles.', { exact: true })).toBeVisible();
      await expect(cuenta.getByRole('button', { name: 'Cerrar sesión', exact: true })).toBeEnabled();
      await dentroDePantalla(cuenta, page);
      await page.evaluate(async () => document.fonts.ready);
      await page.screenshot({
        path: testInfo.outputPath(`perfil-${tema}-${ancho}.png`),
        animations: 'disabled',
      });
      await page.keyboard.press('Escape');
      await expect(perfil).toBeFocused();
      const campana = page.locator('#campana-notificaciones');
      await campana.click();
      const panel = page.getByRole('region', { name: 'Notificaciones', exact: true });
      await expect(panel.locator('app-estado-contenido')).toBeVisible();
      await dentroDePantalla(panel, page);
      await campana.click();
      await page.getByRole('button', { name: 'Publicar notificaciones del contrato', exact: true }).click();
      await page.getByRole('button', { name: 'Publicar notificaciones del contrato', exact: true }).click();
      await campana.click();
      await expect(panel.locator('app-item-notificacion')).toHaveCount(2);
      await expect(panel.locator('.conteo')).toHaveText('2 sin leer');
      await expect(panel.getByRole('tab')).toHaveCount(0);
      await expect(panel.locator('.icono-nivel svg')).toHaveCount(2);
      await panel.locator('app-item-notificacion button').first().hover();
      await dentroDePantalla(panel, page);
      await page.screenshot({
        path: testInfo.outputPath(`notificaciones-${tema}-${ancho}.png`),
        animations: 'disabled',
      });
      await panel.getByRole('button', { name: /Revisión finalizada/ }).click();
      await expect(page).toHaveURL(/\/detalle$/);
      await campana.click();
      await expect(panel.locator('.conteo')).toHaveText('1 sin leer');
      await expect(panel.locator('.item--leida')).toHaveCount(1);
      expect(await page.evaluate(() => (window as typeof window & { __mfPrueba: { montajes: number } }).__mfPrueba.montajes)).toBe(1);
      await page.keyboard.press('Escape');
    }
  expect(errores).toEqual([]);
});

test('los desplegables se excluyen también con teclado y se cierran al abrir la navegación móvil', async ({ page }) => {
  await prepararPortal(page);
  await abrirMf(page);
  const campana = page.locator('#campana-notificaciones'),
    perfil = page.getByRole('button', { name: 'Abrir menú de perfil', exact: true });
  const panel = page.getByRole('region', { name: 'Notificaciones', exact: true }),
    cuenta = page.getByRole('region', { name: 'Información de perfil', exact: true });
  await campana.focus();
  await page.keyboard.press('Enter');
  await expect(panel).toBeVisible();
  await perfil.focus();
  await page.keyboard.press('Enter');
  await expect(cuenta).toBeVisible();
  await expect(panel).toHaveCount(0);
  await campana.focus();
  await page.keyboard.press('Enter');
  await expect(panel).toBeVisible();
  await expect(cuenta).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(campana).toBeFocused();
  await campana.press('Enter');
  await page.locator('app-sidebar').getByRole('link', { name: 'Inicio', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Bienvenidos al Portal de Datos' })).toBeVisible();
  await expect(panel).toHaveCount(0);
  await expect(cuenta).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await perfil.click();
  await page.getByRole('button', { name: 'Abrir menú de aplicaciones', exact: true }).click();
  await expect(cuenta).toHaveCount(0);
  await expect(panel).toHaveCount(0);
  await page.getByRole('button', { name: 'Cerrar menú de aplicaciones', exact: true }).first().press('Escape');
  await expect(cuenta).toHaveCount(0);
  await expect(panel).toHaveCount(0);
  await campana.click();
  await expect(panel).toBeVisible();
  await page.getByRole('button', { name: 'Abrir menú de aplicaciones', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
});

test('la bandeja desplaza registros extensos de los cuatro niveles sin salir del viewport', async ({ page }, testInfo) => {
  await prepararPortal(page);
  await page.setViewportSize({ width: 320, height: 480 });
  await abrirMf(page);
  await page.getByRole('button', { name: 'Publicar lote de notificaciones', exact: true }).click();
  await page.locator('#campana-notificaciones').click();
  const panel = page.getByRole('region', { name: 'Notificaciones', exact: true });
  await expect(panel.locator('app-item-notificacion')).toHaveCount(20);
  await expect(panel.locator('.conteo')).toHaveText('20 sin leer');
  await dentroDePantalla(panel, page);
  const lista = panel.locator('.contenido');
  expect(await lista.evaluate((n) => n.scrollHeight > n.clientHeight)).toBe(true);
  for (const nivel of niveles) await expect(panel.getByRole('button', { name: nivel })).toHaveCount(5);
  const ultima = panel.locator('app-item-notificacion button').last();
  await ultima.scrollIntoViewIfNeeded();
  await expect(ultima).toBeVisible();
  await dentroDePantalla(panel, page);
  await page.screenshot({
    path: testInfo.outputPath('notificaciones-lista-extensa.png'),
    animations: 'disabled',
  });
  await ultima.focus();
  await page.keyboard.press('Escape');
  await expect(page.locator('#campana-notificaciones')).toBeFocused();
});

test('los cuatro niveles mantienen iconos y textos legibles antes y durante el hover en ambos temas', async ({ page }) => {
  await prepararPortal(page);
  await abrirMf(page);
  await page.getByRole('button', { name: 'Publicar lote de notificaciones', exact: true }).click();
  for (const tema of ['claro', 'oscuro'] as const) {
    await cambiarTema(page, tema);
    await page.locator('#campana-notificaciones').click();
    const panel = page.getByRole('region', { name: 'Notificaciones', exact: true });
    for (const nivel of niveles) {
      const item = panel.getByRole('button', { name: nivel }).first();
      for (const hover of [false, true]) {
        if (hover) await item.hover();
        else await page.mouse.move(500, 500);
        expect((await apariencia(item.locator('.icono-nivel svg'))).contraste).toBeGreaterThanOrEqual(3);
        for (const texto of ['.titulo', '.texto']) expect((await apariencia(item.locator(texto))).contraste).toBeGreaterThanOrEqual(4.5);
      }
    }
    await page.keyboard.press('Escape');
  }
});

test('leer una notificación sin destino devuelve el foco a la campana y conserva la URL', async ({ page }) => {
  await prepararPortal(page);
  await abrirMf(page);
  await page.getByRole('button', { name: 'Publicar notificaciones del contrato', exact: true }).click();
  const campana = page.locator('#campana-notificaciones');
  await campana.click();
  const url = page.url();
  await page.getByRole('button', { name: /Documento actualizado/ }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('region', { name: 'Notificaciones', exact: true })).toHaveCount(0);
  await expect(campana).toBeFocused();
  expect(page.url()).toBe(url);
  await campana.press('Enter');
  await expect(page.locator('.item--leida')).toHaveCount(1);
});

test('leer una notificación que apunta a la misma URL conserva el foco y el montaje', async ({ page }) => {
  await prepararPortal(page);
  await abrirMf(page);
  await page.getByRole('button', { name: 'Publicar notificaciones del contrato', exact: true }).click();
  const campana = page.locator('#campana-notificaciones');
  await campana.click();
  await page.getByRole('button', { name: /Revisión finalizada/ }).click();
  await expect(page).toHaveURL(/\/detalle$/);
  await campana.click();
  await page.getByRole('button', { name: /Revisión finalizada/ }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('region', { name: 'Notificaciones', exact: true })).toHaveCount(0);
  await expect(campana).toBeFocused();
  expect(await page.evaluate(() => (window as typeof window & { __mfPrueba: { montajes: number } }).__mfPrueba.montajes)).toBe(1);
});
