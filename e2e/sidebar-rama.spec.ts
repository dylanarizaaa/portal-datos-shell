import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { prepararCatalogo, prepararPortal } from './fixtures/portal.fixture';

/** Dos gobiernos y frentes permiten verificar el ocultamiento sin depender del catálogo del usuario. */
async function prepararRamas(page: Page): Promise<void> {
  await prepararPortal(page);
  const mf = (id: string, etiqueta: string) => ({
    id,
    etiqueta,
    tipo: 'microfrontend',
    activo: true,
    descripcion: 'Aplicación del escenario.',
    icono: 'file',
    url: `/mf/${id}/remoteEntry.json`,
  });
  const frente = (id: string, etiqueta: string, hijos: unknown[]) => ({
    id,
    etiqueta,
    tipo: 'catalogo',
    activo: true,
    descripcion: 'Frente del escenario.',
    icono: 'blocks',
    hijos,
  });
  await prepararCatalogo(page, [
    {
      id: 'procesos',
      etiqueta: 'Gobierno de Procesos',
      tipo: 'catalogo',
      activo: true,
      descripcion: 'Gobierno del escenario.',
      icono: 'network',
      hijos: [
        frente('proyectos', 'Frente de proyectos', [mf('planeacion', 'Planeación'), mf('arquitectura', 'Arquitectura TI')]),
        frente('frente-operaciones', 'Frente de operaciones', [mf('operaciones', 'Operaciones')]),
      ],
    },
    {
      id: 'datos',
      etiqueta: 'Gobierno de Datos',
      tipo: 'catalogo',
      activo: true,
      descripcion: 'Gobierno del escenario.',
      icono: 'database',
      hijos: [mf('base', 'Base de conocimientos')],
    },
  ]);
}

/** Consulta el contador del MF para detectar si explorar el menú creó una instancia adicional. */
function montajes(page: Page): Promise<number> {
  return page.evaluate(() => (window as typeof window & { __mfPrueba: { montajes: number } }).__mfPrueba.montajes);
}

test('los niveles conservan página, instancia e historial mientras se explora', async ({ page }, testInfo) => {
  test.setTimeout(60_000);
  await prepararRamas(page);
  const errores: string[] = [],
    remotos: string[] = [];
  page.on('pageerror', (error) => errores.push(error.message));
  page.on('request', (solicitud) => {
    if (solicitud.url().includes('/mf/')) remotos.push(solicitud.url());
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Bienvenidos al Portal de Datos' })).toBeVisible({
    timeout: 30_000,
  });
  const sidebar = page.locator('app-sidebar');
  await sidebar.getByRole('button', { name: 'Gobierno de Procesos', exact: true }).click();
  await expect(sidebar.getByRole('button', { name: 'Gobierno de Datos', exact: true })).toHaveCount(0);
  await sidebar.getByRole('button', { name: 'Frente de proyectos', exact: true }).click();
  await expect(sidebar.getByRole('button', { name: 'Frente de operaciones', exact: true })).toHaveCount(0);
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: 'Bienvenidos al Portal de Datos' })).toBeVisible();
  expect(remotos).toEqual([]);
  await sidebar.getByRole('link', { name: 'Planeación', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Aplicación de prueba' })).toBeVisible();
  const menuFrente = sidebar.getByRole('button', { name: 'Ver menú de Frente de proyectos', exact: true });
  await expect(menuFrente).toBeVisible();
  await expect(sidebar.locator('.opciones .opcion')).toHaveCount(2);
  await expect(sidebar.getByRole('link', { name: 'Arquitectura TI', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Ir a detalle desde el MF' }).click();
  await expect(sidebar.getByRole('link', { name: 'Detalle del MF', exact: true })).toHaveAttribute('aria-current', 'page');
  const ruta = page.url(),
    peticiones = remotos.length;
  await expect(sidebar.getByRole('button', { name: 'Gestión de prueba', exact: true })).toHaveAttribute('aria-expanded', 'true');
  await expect(sidebar.getByRole('link', { name: 'Resumen del MF' })).toBeVisible();
  await menuFrente.click();
  await expect(sidebar.getByRole('link', { name: 'Arquitectura TI', exact: true })).toBeVisible();
  const planeacion = sidebar.getByRole('link', { name: 'Planeación', exact: true });
  await expect(planeacion).toBeFocused();
  await expect(planeacion).toHaveAttribute('href', '/aplicaciones/planeacion/detalle?estado=pendiente#resumen');
  await planeacion.click();
  await expect(sidebar.getByRole('link', { name: 'Detalle del MF', exact: true })).toBeVisible();
  expect(page.url()).toBe(ruta);
  expect(await montajes(page)).toBe(1);
  for (const nombre of ['Ver menú de Frente de proyectos', 'Ver menú de Gobierno de Procesos', 'Ver menú principal']) {
    const menu = sidebar.getByRole('button', { name: nombre, exact: true });
    await expect(menu).toHaveText(nombre);
    await expect(menu.locator('svg')).toHaveCount(1);
    await menu.click();
    await expect(page).toHaveURL(ruta);
  }
  await sidebar.getByRole('button', { name: 'Gobierno de Datos', exact: true }).click();
  await expect(sidebar.getByRole('link', { name: 'Base de conocimientos', exact: true })).toBeVisible();
  expect(page.url()).toBe(ruta);
  expect(remotos.length).toBe(peticiones);
  await expect(page.getByTestId('contexto-mf')).toContainText('detalle?estado=pendiente#resumen');
  await sidebar.getByRole('button', { name: 'Ver menú principal', exact: true }).click();
  await sidebar.getByRole('button', { name: 'Gobierno de Procesos', exact: true }).click();
  await sidebar.getByRole('button', { name: 'Frente de proyectos', exact: true }).click();
  await sidebar.getByRole('link', { name: 'Planeación', exact: true }).click();
  await expect(sidebar.getByRole('link', { name: 'Detalle del MF', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(menuFrente).toBeVisible();
  expect(await montajes(page)).toBe(1);
  await page.goBack();
  await expect(sidebar.getByRole('link', { name: 'Resumen del MF', exact: true })).toHaveAttribute('aria-current', 'page');
  await page.goForward();
  await expect(sidebar.getByRole('link', { name: 'Detalle del MF', exact: true })).toHaveAttribute('aria-current', 'page');
  for (const tema of ['claro', 'oscuro']) {
    const boton = sidebar.getByRole('button', { name: `Cambiar a tema ${tema}`, exact: true });
    if (await boton.count()) await boton.click();
    await expect(page.locator('html')).toHaveAttribute('data-caos-theme', tema === 'claro' ? 'light' : 'dark');
    await expect(sidebar).toHaveCSS('width', '264px');
    await page.evaluate(async () => document.fonts.ready);
    expect(await page.evaluate(() => document.fonts.check('14px Prospero'))).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath(`rama-${tema}.png`),
      animations: 'disabled',
    });
  }
  await page.reload();
  await expect(sidebar.getByRole('link', { name: 'Detalle del MF', exact: true })).toHaveAttribute('aria-current', 'page');
  expect(errores).toEqual([]);
});

test('móvil permite explorar y volver sin cerrar, contiene el foco y respeta ambos temas', async ({ page }, testInfo) => {
  await prepararRamas(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Bienvenidos al Portal de Datos' })).toBeVisible();
  const sidebar = page.locator('app-sidebar');
  const abrir = page.getByRole('button', { name: 'Abrir menú de aplicaciones', exact: true });
  await abrir.click();
  await sidebar.getByRole('button', { name: 'Gobierno de Procesos', exact: true }).click();
  await sidebar.getByRole('button', { name: 'Frente de proyectos', exact: true }).click();
  await expect(sidebar.getByRole('link', { name: 'Planeación', exact: true })).toBeVisible();
  await expect(page.locator('.estructura')).toHaveClass(/estructura--menu-abierto/);
  await sidebar.getByRole('button', { name: 'Volver a Gobierno de Procesos', exact: true }).click();
  await expect(sidebar.getByRole('button', { name: 'Frente de operaciones', exact: true })).toBeVisible();
  await sidebar.getByRole('button', { name: 'Frente de proyectos', exact: true }).click();
  await sidebar.getByRole('link', { name: 'Planeación', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Aplicación de prueba' })).toBeVisible();
  await expect(page.locator('.estructura')).not.toHaveClass(/estructura--menu-abierto/);
  await abrir.click();
  for (const tema of ['claro', 'oscuro']) {
    const boton = sidebar.getByRole('button', { name: `Cambiar a tema ${tema}`, exact: true });
    if (await boton.count()) await boton.click();
    await sidebar.getByRole('button', { name: 'Ver menú de Frente de proyectos', exact: true }).click();
    await expect(sidebar.getByRole('link', { name: 'Arquitectura TI', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Aplicación de prueba' })).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath(`rama-movil-${tema}.png`),
      animations: 'disabled',
    });
    await sidebar.getByRole('link', { name: 'Planeación', exact: true }).click();
    await abrir.click();
  }
  await sidebar.getByRole('button', { name: /Cambiar a tema/ }).focus();
  await page.keyboard.press('Tab');
  await expect(sidebar.getByRole('button', { name: 'Cerrar menú de aplicaciones', exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(abrir).toBeFocused();
  await page.setViewportSize({ width: 320, height: 568 });
  await abrir.click();
  await expect(sidebar.getByRole('link', { name: 'Resumen del MF', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await sidebar.getByRole('button', { name: 'Gestión de prueba', exact: true }).click();
  await sidebar.getByRole('link', { name: 'Detalle del MF', exact: true }).click();
  await expect(page).toHaveURL(/\/detalle$/);
  await expect(page.locator('.estructura')).not.toHaveClass(/estructura--menu-abierto/);
  expect(await montajes(page)).toBe(1);
});

for (const { caso, menu, destino } of [
  { caso: 'sin menú', menu: [], destino: '/aplicaciones/planeacion/detalle?origen=portal' },
  { caso: 'con un único enlace a su raíz', menu: [{ etiqueta: 'Resumen del MF', ruta: '' }], destino: '/aplicaciones/planeacion' },
]) {
  test(`un MF ${caso} mantiene el catálogo y marca los padres al volver`, async ({ page }) => {
    await prepararRamas(page);
    const fuente = readFileSync(resolve('e2e/fixtures/montar.mjs'), 'utf8');
    const body = fuente.replace(/export const menu = \[[\s\S]*?\];/, `export const menu = ${JSON.stringify(menu)};`);
    await page.route('**/mf/planeacion/montar.mjs', (ruta) => ruta.fulfill({ contentType: 'text/javascript', body }));
    await page.goto(destino);
    await expect(page.getByRole('heading', { name: 'Aplicación de prueba' })).toBeVisible();
    const sidebar = page.locator('app-sidebar');
    const acceso = sidebar.getByRole('link', { name: 'Planeación', exact: true });
    await expect(acceso).toHaveAttribute('aria-current', 'page');
    await expect(acceso).toHaveAttribute('href', destino);
    await expect(sidebar.getByRole('link', { name: 'Arquitectura TI' })).toBeVisible();
    await acceso.click();
    await expect(acceso).toBeVisible();
    for (const [accion, seleccion] of [
      ['Ver menú de Gobierno de Procesos', 'Frente de proyectos'],
      ['Ver menú principal', 'Gobierno de Procesos'],
    ] as const) {
      await sidebar.getByRole('button', { name: accion, exact: true }).click();
      const grupo = sidebar.getByRole('button', { name: seleccion, exact: true });
      await expect(grupo).toBeFocused();
      expect(await grupo.evaluate((nodo) => getComputedStyle(nodo, '::after').width)).toBe('3px');
      await expect(grupo.locator('.indicador-rama')).toBeVisible();
    }
    await expect(page).toHaveURL(destino);
    expect(await montajes(page)).toBe(1);
  });
}
