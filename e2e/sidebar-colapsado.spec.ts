import { expect, test, type Page } from '@playwright/test';
import { abrirMf, prepararCatalogo, prepararPortal } from './fixtures/portal.fixture';

test.beforeEach(async ({ page }) => prepararPortal(page));

test('al recargar conserva el tema y el menú de escritorio sin abrir la navegación móvil', async ({ page }) => {
  await page.goto('/inicio');
  const sidebar = page.locator('app-sidebar');
  await sidebar.getByRole('button', { name: 'Cambiar a tema claro' }).click();
  await sidebar.getByRole('button', { name: 'Contraer menú' }).click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-caos-theme', 'light');
  await expect(sidebar).toHaveCSS('width', '76px');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.getByRole('button', { name: 'Abrir menú de aplicaciones' }).click();
  await expect(sidebar.getByRole('button', { name: 'Gobierno de prueba' })).toBeVisible();
  await expect(sidebar.getByRole('searchbox')).toHaveCount(0);
  await sidebar.getByRole('button', { name: 'Cerrar menú de aplicaciones' }).click();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(sidebar).toHaveCSS('width', '76px');
  const pie = sidebar.locator('.controles');
  const expandir = pie.getByRole('button', { name: 'Expandir menú' });
  const tema = pie.getByRole('button', { name: 'Cambiar a tema oscuro' });
  // Se miden juntos para comparar el mismo fotograma al pasar de móvil a escritorio.
  const [posicionExpandir, posicionTema] = await pie.getByRole('button').evaluateAll((botones) =>
    botones.map((boton) => {
      const { x, top, bottom } = boton.getBoundingClientRect();
      return { x, top, bottom };
    }),
  );
  expect(posicionExpandir.x).toBe(posicionTema.x);
  expect(posicionExpandir.bottom).toBeLessThan(posicionTema.top);
  await expandir.focus();
  await page.keyboard.press('Tab');
  await expect(tema).toBeFocused();
  await expandir.click();
  await expect(sidebar.getByRole('button', { name: 'Contraer menú' })).toBeVisible();
  await page.reload();
  await expect(sidebar).toHaveCSS('width', '264px');
  const margenDerecho = await tema.evaluate((boton) => {
    const pie = boton.parentElement!;
    return pie.getBoundingClientRect().right - boton.getBoundingClientRect().right;
  });
  expect(margenDerecho).toBeGreaterThanOrEqual(0);
  expect(margenDerecho).toBeLessThanOrEqual(8);
  await expect(page.locator('main').getByRole('searchbox')).toBeVisible();
});

/** Abre un MF y espera que termine la transición al menú compacto antes de medir su panel. */
async function abrirSidebarColapsado(page: Page): Promise<void> {
  await abrirMf(page);
  await page.getByRole('button', { name: 'Contraer menú', exact: true }).click();
  await expect(page.locator('app-sidebar')).toHaveCSS('width', '76px');
}

test('el panel permite cruzar desde el icono y navegar por los hijos sin expandir la barra', async ({ page }, testInfo) => {
  await abrirSidebarColapsado(page);
  const grupo = page
    .getByRole('navigation', { name: 'Aplicaciones', exact: true })
    .getByRole('button', { name: 'Planeación de prueba', exact: true });
  const principal = await page.locator('main').boundingBox();
  await grupo.hover();
  const panel = page.locator('app-sidebar').getByRole('region', { name: 'Navegación de aplicaciones' });
  await expect(panel).toBeVisible();
  const enlace = panel.getByRole('link', { name: 'Resumen del MF', exact: true });
  const destino = await enlace.boundingBox();
  expect(destino).not.toBeNull();
  await page.mouse.move(destino!.x + destino!.width / 2, destino!.y + destino!.height / 2, {
    steps: 12,
  });
  await expect(panel).toBeVisible();
  await expect(page.locator('app-sidebar')).toHaveCSS('width', '76px');
  expect((await page.locator('main').boundingBox())!.x).toBe(principal!.x);
  await panel.getByRole('button', { name: 'Gestión de prueba', exact: true }).click();
  await expect(panel.getByRole('link', { name: 'Detalle del MF', exact: true })).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath('sidebar-panel-colapsado.png'),
    animations: 'disabled',
  });
  await panel.getByRole('link', { name: 'Detalle del MF', exact: true }).click();
  await expect(page).toHaveURL(/\/aplicaciones\/planeacion\/detalle$/);
  await expect(panel).toHaveCount(0);
  await expect(page.locator('app-sidebar')).toHaveCSS('width', '76px');
});

test('Tab pasa por el menú sin abrirlo y Escape devuelve el foco al cerrar el panel', async ({ page }) => {
  await abrirSidebarColapsado(page);
  const grupo = page
    .getByRole('navigation', { name: 'Aplicaciones', exact: true })
    .getByRole('button', { name: 'Planeación de prueba', exact: true });
  const panel = page.locator('app-sidebar').getByRole('region', { name: 'Navegación de aplicaciones' });
  await page.locator('app-sidebar').getByRole('link', { name: 'Inicio', exact: true }).focus();
  await page.keyboard.press('Tab');
  await expect(grupo).toBeFocused();
  await expect(panel).toHaveCount(0);
  await grupo.press('ArrowRight');
  await expect(panel).toBeVisible();
  await expect(panel.locator('a[href], button:not([disabled])').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await expect(grupo).toBeFocused();
  await grupo.press('Enter');
  await expect(panel).toBeVisible();
  await expect(page.locator('app-sidebar')).toHaveCSS('width', '76px');
  const perfil = page.getByRole('button', { name: 'Abrir menú de perfil', exact: true });
  await perfil.click();
  await expect(panel).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Cerrar menú de perfil', exact: true })).toBeFocused();
});

test('el panel al final del árbol cabe en el viewport y desplaza sus opciones internamente', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1024, height: 480 });
  const gobiernos = Array.from({ length: 25 }, (_, indice) => {
    const aplicaciones = Array.from({ length: indice === 24 ? 35 : 1 }, (_, hijo) => ({
      id: `aplicacion-${indice}-${hijo}`,
      tipo: 'microfrontend',
      activo: true,
      etiqueta: `Aplicación ${hijo + 1}`,
      descripcion: 'Aplicación del escenario.',
      icono: 'file',
      url: `/mf/escenario-${indice}-${hijo}/remoteEntry.json`,
    }));
    return {
      id: `grupo-${indice}`,
      tipo: 'catalogo',
      activo: true,
      etiqueta: `Grupo ${indice + 1}`,
      descripcion: 'Grupo del escenario de navegación.',
      icono: 'network',
      hijos:
        indice === 24
          ? [
              {
                id: 'subgrupo-final',
                tipo: 'catalogo',
                activo: true,
                etiqueta: 'Aplicaciones del grupo',
                descripcion: 'Subgrupo del escenario.',
                icono: 'network',
                hijos: aplicaciones,
              },
            ]
          : aplicaciones,
    };
  });
  await prepararCatalogo(page, gobiernos);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Bienvenidos al Portal de Datos' })).toBeVisible();
  await page.getByRole('button', { name: 'Contraer menú', exact: true }).click();
  const grupo = page.locator('app-sidebar').getByRole('button', { name: 'Aplicaciones', exact: true });
  await grupo.hover();
  const panel = page.locator('app-sidebar').getByRole('region', { name: 'Navegación de aplicaciones' });
  await expect(panel).toBeVisible();
  await panel.getByRole('button', { name: 'Grupo 25', exact: true }).click();
  await panel.getByRole('button', { name: 'Aplicaciones del grupo', exact: true }).click();
  await expect
    .poll(async () => {
      const caja = await panel.boundingBox();
      return !!caja && caja.y >= 0 && caja.y + caja.height <= 480;
    })
    .toBe(true);
  const limites = await panel.boundingBox();
  expect(limites).not.toBeNull();
  expect(limites!.y).toBeGreaterThanOrEqual(0);
  expect(limites!.y + limites!.height).toBeLessThanOrEqual(480);
  expect(limites!.x + limites!.width).toBeLessThanOrEqual(1024);
  await panel.getByRole('button', { name: 'Volver a Grupo 25', exact: true }).click({ trial: true });
  const ultima = panel.getByRole('link', { name: 'Aplicación 35', exact: true });
  await ultima.scrollIntoViewIfNeeded();
  await expect(ultima).toBeVisible();
  await expect(panel).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath('sidebar-panel-limites.png'),
    animations: 'disabled',
  });
  await page.setViewportSize({ width: 1100, height: 520 });
  await expect(panel).toHaveCount(0);
});
