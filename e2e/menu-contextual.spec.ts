import { expect, test } from '@playwright/test';
import { prepararPortal } from './fixtures/portal.fixture';

const base = '/aplicaciones/planeacion/';

test.beforeEach(async ({ page }) => {
  await prepararPortal(page);
  await page.route('**/mf/planeacion/montar.mjs', (ruta) =>
    ruta.fulfill({ contentType: 'text/javascript', path: 'e2e/fixtures/proyectos.mjs' }),
  );
});

test('el hover de Proyectos cubre el nombre y la flecha sin extenderse a los hijos', async ({ page }, testInfo) => {
  await page.goto(base + 'informacion/123');
  const menu = page.locator('app-sidebar');
  const enlace = menu.getByRole('link', { name: 'Proyectos', exact: true });
  const flecha = menu.getByRole('button', { name: 'Contraer Proyectos' });
  const hijo = menu.getByRole('link', { name: 'Planeación', exact: true });
  const reposo = await enlace.evaluate((nodo) => getComputedStyle(nodo).backgroundColor);
  const otraFila = menu.getByRole('link', { name: 'Reportes' });
  await otraFila.hover();
  const hover = await otraFila.evaluate(async (nodo) => {
    await Promise.all(nodo.getAnimations().map((animacion) => animacion.finished));
    return getComputedStyle(nodo).backgroundColor;
  });
  expect(hover).not.toBe(reposo);
  for (const zona of [enlace, flecha]) {
    await zona.hover();
    await expect(enlace).toHaveCSS('background-color', hover);
    await expect(flecha).toHaveCSS('background-color', hover);
    await expect(hijo).toHaveCSS('background-color', reposo);
  }
  await expect(enlace).toHaveCSS('border-top-right-radius', '0px');
  await expect(flecha).toHaveCSS('border-top-left-radius', '0px');
  await menu.screenshot({ path: testInfo.outputPath('hover.png'), animations: 'disabled' });
  await hijo.hover();
  await expect(enlace).toHaveCSS('background-color', reposo);
  await expect(flecha).toHaveCSS('background-color', reposo);
});

test('los grupos internos se abren en la lista y se recuperan al navegar a un hijo', async ({ page }, testInfo) => {
  await page.goto(base + 'informacion/123');
  const menu = page.locator('app-sidebar');
  const grupo = menu.getByRole('button', { name: 'Configuración', exact: true });
  const accesos = menu.getByRole('button', { name: 'Accesos', exact: true });
  const permisos = menu.getByRole('link', { name: 'Permisos' });
  const menuGobierno = menu.getByRole('button', { name: 'Ver menú de Gobierno de prueba', exact: true });
  await expect(grupo).toHaveAttribute('aria-expanded', 'false');
  await grupo.click();
  await accesos.click();
  await expect(permisos).toBeVisible();
  await expect(menuGobierno).toBeVisible();
  await expect(menu.getByRole('link', { name: 'Información' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByTestId('ruta-proyecto')).toHaveText(base + 'informacion/123');
  await menu.locator('.desplegar').hover();
  await menu.screenshot({ path: testInfo.outputPath('grupos.png'), animations: 'disabled' });
  await grupo.click();
  await expect(permisos).toHaveCount(0);
  await grupo.click();
  await permisos.click();
  await expect(permisos).toHaveAttribute('aria-current', 'page');
  await page.reload();
  await expect(grupo).toHaveAttribute('aria-expanded', 'true');
  await expect(accesos).toHaveAttribute('aria-expanded', 'true');
  await expect(permisos).toHaveAttribute('aria-current', 'page');
  await menuGobierno.click();
  await expect(menu.getByRole('link', { name: 'Planeación de prueba' })).toBeVisible();
  await expect(page.getByTestId('ruta-proyecto')).toHaveText(base + 'permisos');
});

test('el listado abre un proyecto, cambia de ID y sale sin remontar el MF ni mezclar enlaces', async ({ page }) => {
  await page.goto(base + 'proyectos');
  const aside = page.locator('app-sidebar');
  const actual = page.getByTestId('ruta-proyecto');
  const seleccionado = aside.locator('.opciones [aria-current="page"]');
  await expect(seleccionado).toHaveText('Proyectos');
  await expect(aside.getByText('Información', { exact: true })).toHaveCount(0);
  await expect(aside.locator('.desplegar')).toHaveCount(0);
  const montaje = await actual.getAttribute('data-montaje');
  await page.getByText('Abrir informacion/123').click();
  await expect(seleccionado).toHaveText('Información');
  await expect(aside.getByRole('link', { name: 'Reportes' })).toBeVisible();
  await expect(aside.getByRole('button', { name: 'Gestión', exact: true })).toBeVisible();
  await expect(aside.locator('.opciones a')).toHaveText(['Proyectos', 'Información', 'Planeación', 'Documentos', 'Reportes']);
  await expect(aside.locator('.con-contexto > a .indicador-rama')).toBeVisible();
  await aside.getByRole('link', { name: 'Planeación', exact: true }).click();
  await expect(actual).toHaveText(base + 'planeacion/123');
  await expect(seleccionado).toHaveText('Planeación');
  await aside.getByRole('button', { name: 'Contraer Proyectos' }).click();
  await expect(aside.locator('.subitems')).toBeHidden();
  await page.getByText('Abrir informacion/456').click();
  await expect(aside.locator('.subitems')).toBeVisible();
  await expect(seleccionado).toHaveText('Información');
  await expect(aside.locator('a[href*="123"]')).toHaveCount(0);
  await aside.getByRole('link', { name: 'Documentos' }).click();
  await expect(actual).toHaveText(base + 'documentos/456');
  await aside.getByRole('link', { name: 'Proyectos', exact: true }).click();
  await expect(actual).toHaveText(base + 'proyectos');
  await expect(seleccionado).toHaveText('Proyectos');
  await expect(aside.locator('a[href*="456"]')).toHaveCount(0);
  await page.goBack();
  await expect(seleccionado).toHaveText('Documentos');
  await page.goForward();
  await expect(seleccionado).toHaveText('Proyectos');
  await page.getByText('Abrir informacion/123').click();
  await expect(aside.locator('.subitems')).toBeVisible();
  await aside.getByRole('link', { name: 'Reportes' }).click();
  await expect(seleccionado).toHaveText('Reportes');
  await expect(actual).toHaveAttribute('data-montaje', montaje!);
  await expect(aside.locator('.subitems, .desplegar')).toHaveCount(0);
  await page.getByText('Abrir informacion/456').click();
  await expect(seleccionado).toHaveText('Información');
  await aside.getByRole('link', { name: 'Inicio', exact: true }).click();
  await expect(aside.locator('a[href*="456"]')).toHaveCount(0);
  await expect(actual).toHaveCount(0);
});

test('una entrada directa a un contexto anidado recupera sus parámetros y vuelve al grupo original', async ({ page }) => {
  await page.goto(base + 'sede/BOG/proyecto/P-23?origen=correo#detalle');
  const aside = page.locator('app-sidebar');
  await expect(aside.getByRole('link', { name: 'Ficha' })).toHaveAttribute('aria-current', 'page');
  await aside.getByRole('link', { name: 'Equipo' }).click();
  await expect(page.getByTestId('ruta-proyecto')).toHaveText(base + 'equipo/P-23/BOG');
  await page.reload();
  await expect(aside.getByRole('link', { name: 'Equipo' })).toHaveAttribute('aria-current', 'page');
  await expect(aside.getByRole('link', { name: 'Ficha' })).toHaveAttribute('href', base + 'sede/BOG/proyecto/P-23');
  await aside.getByRole('link', { name: 'Sedes', exact: true }).click();
  await expect(aside.getByRole('link', { name: 'Sedes' })).toHaveAttribute('aria-current', 'page');
  const grupo = aside.getByRole('button', { name: 'Gestión', exact: true });
  await expect(grupo).toHaveAttribute('aria-expanded', 'true');
  await expect(aside.getByRole('link', { name: 'Proyectos' })).toBeVisible();
  await grupo.click();
  await expect(aside.getByRole('link', { name: 'Sedes' })).toHaveCount(0);
  await expect(page.getByTestId('ruta-proyecto')).toHaveText(base + 'sedes');
  await expect(aside.getByRole('button', { name: 'Gestión', exact: true })).toBeVisible();
});

test('el foco pasa del botón del menú de gobierno a las opciones del MF y conserva la selección', async ({ page }) => {
  await page.goto(base + 'informacion/123');
  const menu = page.locator('app-sidebar');
  const menuGobierno = menu.getByRole('button', { name: 'Ver menú de Gobierno de prueba', exact: true });
  const listado = menu.getByRole('link', { name: 'Proyectos', exact: true });
  await expect(listado).toBeVisible();
  await expect(menu.getByRole('searchbox')).toHaveCount(0);
  await menuGobierno.focus();
  await page.keyboard.press('Tab');
  await expect(listado).toBeFocused();
  await listado.press('ArrowDown');
  await expect(menu.locator('.desplegar')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(listado).toBeFocused();
  await expect(menu.getByRole('link', { name: 'Información' })).toHaveAttribute('aria-current', 'page');
});

test('el panel colapsado permite plegar y desplegar con teclado sin cambiar de página', async ({ page }) => {
  await page.goto(base + 'informacion/123');
  const aside = page.locator('app-sidebar');
  await expect(aside.getByRole('link', { name: 'Información' })).toBeVisible();
  await aside.getByRole('button', { name: 'Contraer menú' }).click();
  const disparador = aside.getByRole('button', { name: 'Planeación de prueba', exact: true });
  await disparador.press('ArrowRight');
  const panel = aside.getByRole('region', { name: 'Navegación de aplicaciones' });
  const listado = panel.getByRole('link', { name: 'Proyectos', exact: true });
  const flecha = panel.locator('.desplegar');
  await expect(panel.getByRole('button', { name: 'Ver menú de Gobierno de prueba', exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(panel.getByRole('searchbox')).toHaveCount(0);
  await expect(listado).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(flecha).toBeFocused();
  await expect(flecha).toHaveAttribute('aria-controls', 'panel-subitems');
  await flecha.press('Space');
  await expect(flecha).toHaveAttribute('aria-expanded', 'false');
  await expect(panel.getByRole('link', { name: 'Información' })).toHaveCount(0);
  await expect(page.getByTestId('ruta-proyecto')).toHaveText(base + 'informacion/123');
  await page.keyboard.press('Tab');
  await expect(panel.getByRole('link', { name: 'Reportes' })).toBeFocused();
  await flecha.press('Enter');
  await expect(flecha).toHaveAttribute('aria-expanded', 'true');
  await expect(panel.getByRole('link', { name: 'Información' })).toHaveAttribute('aria-current', 'page');
  await listado.press('Enter');
  await expect(page.getByTestId('ruta-proyecto')).toHaveText(base + 'proyectos');
  await expect(panel).toHaveCount(0);
  await expect(disparador).toBeVisible();
});

test('una ruta sin identificador conserva el menú general sin publicar plantillas', async ({ page }) => {
  await page.goto(base + 'informacion?proyectoId=123#detalle');
  const aside = page.locator('app-sidebar');
  await expect(aside.getByRole('link', { name: 'Proyectos', exact: true })).toBeVisible();
  await expect(aside.locator('.opciones [aria-current="page"], a[href*=":proyectoId"]')).toHaveCount(0);
  await expect(aside.getByRole('link', { name: 'Planeación', exact: true })).toHaveCount(0);
});

test('un contexto ambiguo se rechaza antes del montaje y conserva el catálogo al reintentar', async ({ page }) => {
  await page.route('**/mf/planeacion/montar.mjs', (ruta) =>
    ruta.fulfill({
      contentType: 'text/javascript',
      body: `export const menu = [
      { etiqueta: 'Proyectos', ruta: 'proyectos', opciones: [{ etiqueta: 'Ficha', ruta: 'informacion/:id' }] },
      { etiqueta: 'Nuevo', ruta: 'informacion/nuevo' }
    ];
    export async function montar() { window.montajeInvalido = true; return { actualizar() {}, desmontar() {} }; }`,
    }),
  );
  await page.goto(base + 'informacion/123');
  const error = page.getByRole('heading', { name: 'No pudimos abrir Planeación de prueba' });
  await expect(error).toBeVisible();
  await page.getByRole('button', { name: 'Reintentar' }).click();
  await expect(error).toBeVisible();
  await expect(page.locator('app-sidebar').getByRole('link', { name: 'Planeación de prueba' })).toBeVisible();
  await expect(page.locator('app-sidebar').getByText('Ficha')).toHaveCount(0);
  expect(await page.evaluate(() => 'montajeInvalido' in window)).toBe(false);
});

for (const ancho of [1440, 390, 320]) {
  test.describe(`pantalla de ${ancho}px`, () => {
    test.use({ viewport: { width: ancho, height: 820 }, hasTouch: ancho < 768, isMobile: ancho < 768 });
    for (const tema of ['light', 'dark']) {
      test(`el acordeón conserva los hermanos y la selección en ${tema} a ${ancho}px`, async ({ page }, testInfo) => {
        await page.goto(base + 'planeacion/123?origen=inicio#resumen');
        const aside = page.locator('app-sidebar');
        const abrir = page.getByRole('button', { name: 'Abrir menú de aplicaciones' });
        await expect(page.getByTestId('ruta-proyecto')).toContainText('planeacion/123');
        if (ancho < 768) await abrir.tap();
        const html = page.locator('html');
        if ((await html.getAttribute('data-caos-theme')) !== tema) {
          await aside.getByRole('button', { name: /Cambiar a tema/ }).click();
        }
        await expect(html).toHaveAttribute('data-caos-theme', tema);
        await expect(aside.locator('.opciones [aria-current="page"]')).toHaveText('Planeación');
        const listado = aside.getByRole('link', { name: 'Proyectos', exact: true });
        const flecha = aside.locator('.desplegar');
        await expect(listado).toBeInViewport();
        await expect(flecha).toHaveAttribute('aria-expanded', 'true');
        await expect(aside.getByRole('link', { name: 'Reportes' })).toBeInViewport();
        expect(await aside.evaluate((nodo) => nodo.scrollWidth <= nodo.clientWidth)).toBe(true);
        await page.screenshot({ path: testInfo.outputPath('contexto.png'), animations: 'disabled' });
        const informacion = aside.getByRole('link', { name: 'Información' });
        if (ancho < 768) await flecha.tap();
        else await flecha.click();
        await expect(flecha).toHaveAccessibleName('Expandir Proyectos');
        await expect(informacion).toBeHidden();
        await expect(listado).toBeVisible();
        await expect(page.getByTestId('ruta-proyecto')).toHaveText(base + 'planeacion/123?origen=inicio#resumen');
        if (ancho < 768) await flecha.tap();
        else await flecha.click();
        await expect(flecha).toHaveAccessibleName('Contraer Proyectos');
        await expect(informacion).toBeVisible();
        if (ancho < 768) await informacion.tap();
        else await informacion.click();
        await expect(page.getByTestId('ruta-proyecto')).toHaveText(base + 'informacion/123');
        if (ancho < 768) await abrir.tap();
        if (ancho < 768) await listado.tap();
        else await listado.click();
        await expect(page.getByTestId('ruta-proyecto')).toHaveText(base + 'proyectos');
        if (ancho < 768) await expect(abrir).toBeVisible();
      });
    }
  });
}
