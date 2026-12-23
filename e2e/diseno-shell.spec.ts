import { expect, test } from '@playwright/test';
import { abrirMf, prepararPortal } from './fixtures/portal.fixture';

test.beforeEach(async ({ page }) => prepararPortal(page));

test('el sidebar colapsa a iconos y recupera el árbol conservando sus destinos', async ({ page }, testInfo) => {
  await abrirMf(page);
  await page.getByRole('button', { name: 'Contraer menú', exact: true }).click();
  await expect(page.locator('app-sidebar')).toHaveCSS('width', '76px');
  await expect(page.locator('.marca-simbolo')).toBeVisible();
  await expect(page.locator('.marca-completa')).not.toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath('sidebar-colapsado.png'),
    animations: 'disabled',
  });
  await page.getByRole('button', { name: 'Expandir menú', exact: true }).click();
  await expect(page.locator('app-sidebar')).toHaveCSS('width', '264px');
  await expect(page.getByRole('link', { name: 'Resumen del MF', exact: true })).toBeVisible();
  const espacios = await page
    .locator('app-sidebar .opciones > .lista > li + li')
    .evaluateAll((elementos) => elementos.map((elemento) => Number.parseFloat(getComputedStyle(elemento).marginBlockStart)));
  expect(espacios.length).toBeGreaterThan(0);
  expect(espacios.every((espacio) => espacio === 3)).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath('sidebar-expandido.png'),
    animations: 'disabled',
  });
});

test('el desplegable vacío reutiliza estado-contenido y cierra con campana, Escape o clic externo', async ({ page }, testInfo) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Bienvenidos al Portal de Datos' })).toBeVisible();
  const campana = page.locator('#campana-notificaciones');
  const panel = page.getByRole('region', { name: 'Notificaciones', exact: true });
  await campana.click();
  await expect(panel).toBeVisible();
  await expect(panel.locator('app-estado-contenido')).toBeVisible();
  await expect(panel.getByRole('heading', { name: 'Sin notificaciones' })).toHaveCount(0);
  await expect(panel.getByText('Todas', { exact: true })).toHaveCount(0);
  await expect(panel.getByText('No leídos', { exact: true })).toHaveCount(0);
  await expect(page.locator('.estructura')).not.toHaveAttribute('inert');
  await expect(page.locator('body')).not.toHaveCSS('overflow-y', 'hidden');
  await expect(campana).toBeFocused();
  const botonPerfil = page.getByRole('button', { name: 'Abrir menú de perfil', exact: true });
  const cajaCampana = await campana.boundingBox();
  const cajaPerfil = await botonPerfil.boundingBox();
  const grupo = (await page.getByRole('group', { name: 'Notificaciones y cuenta' }).boundingBox())!;
  const cajaPanel = (await panel.boundingBox())!;
  expect(grupo.height).toBe(40);
  expect(cajaCampana?.width).toBe(34);
  expect(cajaCampana?.height).toBe(32);
  expect(cajaPerfil!.width).toBeGreaterThan(cajaCampana!.width);
  expect(cajaPerfil?.height).toBe(cajaCampana?.height);
  expect(cajaPanel.x + cajaPanel.width).toBeCloseTo(grupo.x + grupo.width, 0);
  await page.screenshot({
    path: testInfo.outputPath('notificaciones-vacio.png'),
    animations: 'disabled',
  });

  await campana.click();
  await expect(panel).toHaveCount(0);
  await campana.click();
  await expect(panel).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await expect(campana).toBeFocused();
  await campana.click();
  await page.getByRole('button', { name: 'Abrir menú de perfil' }).click();
  await expect(panel).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Cerrar menú de perfil', exact: true })).toBeFocused();
});

test('el MF y los estados ocupan todo el contenido principal en escritorio y móvil', async ({ page }, testInfo) => {
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto('/aplicaciones/deshabilitado');
    await expect(page.getByRole('heading', { name: 'Aplicación no disponible' })).toBeVisible();
    const principal = await page.locator('main').boundingBox();
    const estado = await page.locator('app-ruta-no-encontrada app-estado-contenido').boundingBox();
    expect(principal).not.toBeNull();
    expect(estado).not.toBeNull();
    expect(estado!.width).toBeCloseTo(principal!.width, 0);
    expect(estado!.height).toBeCloseTo(principal!.height, 0);
    expect(principal!.height).toBeCloseTo(viewport.height - 52, 0);
    await page.screenshot({
      path: testInfo.outputPath(`estado-completo-${viewport.width}.png`),
      animations: 'disabled',
    });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/aplicaciones/planeacion');
  await expect(page.getByRole('heading', { name: 'Aplicación de prueba' })).toBeVisible();
  const principal = await page.locator('main').boundingBox();
  const montaje = await page.locator('.mf-montaje').boundingBox();
  expect(montaje!.height).toBeCloseTo(principal!.height, 0);
  expect(montaje!.width).toBeCloseTo(principal!.width, 0);
});

test('la lista de notificaciones conserva la lectura y navega al destino del contrato', async ({ page }, testInfo) => {
  await abrirMf(page);
  await page.getByRole('button', { name: 'Publicar notificaciones del contrato', exact: true }).click();
  const campana = page.locator('#campana-notificaciones');
  await page.getByRole('button', { name: 'Abrir notificaciones desde el MF', exact: true }).click();
  const panel = page.getByRole('region', { name: 'Notificaciones', exact: true });
  await expect(panel.locator('app-item-notificacion')).toHaveCount(2);
  await expect(campana).toHaveAttribute('aria-label', /2 notificaciones sin leer/);
  await page.screenshot({
    path: testInfo.outputPath('notificaciones-lista.png'),
    animations: 'disabled',
  });
  await panel.getByRole('button', { name: /Revisión finalizada/ }).click();
  await expect(page).toHaveURL(/\/aplicaciones\/planeacion\/detalle$/);
  await expect(page.getByRole('heading', { name: 'Aplicación de prueba' })).toBeVisible();
  await expect(panel).toHaveCount(0);
  await expect(campana).toHaveAttribute('aria-label', /1 notificación sin leer/);
});

test('la navegación móvil cierra con X y el desplegable permanece dentro del viewport', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Bienvenidos al Portal de Datos' })).toBeVisible();
  const abrir = page.getByRole('button', { name: 'Abrir menú de aplicaciones', exact: true });
  await abrir.click();
  const cerrar = page.locator('app-sidebar').getByRole('button', { name: 'Cerrar menú de aplicaciones', exact: true });
  await expect(cerrar).toBeFocused();
  await expect(page.locator('app-sidebar')).toHaveCSS('width', '288px');
  await page.screenshot({ path: testInfo.outputPath('sidebar-movil.png'), animations: 'disabled' });
  await cerrar.click();
  await expect(abrir).toBeFocused();
  await page.locator('#campana-notificaciones').click();
  const panel = page.getByRole('region', { name: 'Notificaciones', exact: true });
  await expect(panel).toBeVisible();
  const limites = await panel.boundingBox();
  expect(limites).not.toBeNull();
  expect(limites!.x).toBeGreaterThanOrEqual(0);
  expect(limites!.x + limites!.width).toBeLessThanOrEqual(390);
  await page.screenshot({
    path: testInfo.outputPath('notificaciones-movil.png'),
    animations: 'disabled',
  });
});
