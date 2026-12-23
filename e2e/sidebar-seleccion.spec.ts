import { expect, test, type Page, type Locator } from '@playwright/test';
import { prepararCatalogo, prepararPortal } from './fixtures/portal.fixture';

/** Árbol con hermanos y subfrente para separar selección central de exploración lateral. */
async function prepararSeleccion(page: Page): Promise<void> {
  await prepararPortal(page);
  const mf = (id: string, etiqueta: string) => ({
    id,
    etiqueta,
    tipo: 'microfrontend',
    activo: true,
    descripcion: 'Aplicación de prueba',
    icono: 'file',
    url: `/mf/${id}/remoteEntry.json`,
  });
  const grupo = (id: string, etiqueta: string, hijos: unknown[]) => ({
    id,
    etiqueta,
    tipo: 'catalogo',
    activo: true,
    descripcion: `Espacio de ${etiqueta}`,
    icono: 'network',
    hijos,
  });
  await prepararCatalogo(page, [
    grupo('pruebas', 'Gobierno de prueba', [
      grupo('proyectos', 'Frente de proyectos', [
        grupo('ingenieria', 'Subfrente de ingeniería', [mf('planeacion', 'Planeación de prueba'), mf('revision', 'Revisión')]),
      ]),
      grupo('operaciones', 'Frente de operaciones', [mf('operacion-app', 'Operaciones')]),
    ]),
    grupo('datos', 'Gobierno de Datos', [mf('base', 'Base de conocimientos')]),
  ]);
}

/** Verifica la selección visual de una opción y si corresponde mostrar el indicador de una rama activa. */
async function seleccionado(opcion: Locator, punto: boolean): Promise<void> {
  await expect(opcion).toHaveClass(/opcion--activa/);
  await expect(opcion.locator('.indicador-rama')).toHaveCount(punto ? 1 : 0);
}

test('las tarjetas seleccionan sin expandir, Volver abre el padre del menú y el MF muestra sus opciones', async ({ page }) => {
  await prepararSeleccion(page);
  await page.goto('/');
  const aside = page.locator('app-sidebar');
  const gobierno = aside.getByRole('button', { name: 'Gobierno de prueba', exact: true });
  await expect(gobierno).toBeVisible();
  await page.getByRole('link', { name: 'Ver Gobierno de prueba', exact: true }).click();
  await seleccionado(gobierno, false);
  await expect(gobierno).toHaveAttribute('aria-current', 'location');
  await expect(aside.getByRole('button', { name: 'Gobierno de Datos', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Explorar Frente de proyectos', exact: true }).click();
  await seleccionado(gobierno, true);
  await gobierno.click();
  const frente = aside.getByRole('button', { name: 'Frente de proyectos', exact: true });
  await seleccionado(frente, true);
  await expect(frente).toHaveAttribute('aria-current', 'location');
  await expect(page).toHaveURL(/\/catalogo\/proyectos$/);
  await frente.click();
  await expect(aside.locator('.opcion--activa')).toHaveCount(0);
  await expect(page).toHaveURL('/catalogo/proyectos');
  await page.getByRole('link', { name: 'Explorar Subfrente de ingeniería', exact: true }).click();
  await seleccionado(aside.getByRole('button', { name: 'Subfrente de ingeniería', exact: true }), true);
  await expect(page).toHaveURL('/catalogo/ingenieria');
  await aside.getByRole('button', { name: 'Volver a Gobierno de prueba', exact: true }).click();
  await expect(page).toHaveURL('/catalogo/pruebas');
  await expect(page.getByRole('heading', { name: 'Gobierno de prueba', exact: true })).toBeVisible();
  await expect(frente).not.toHaveClass(/opcion--activa/);
  await page.goBack();
  await expect(page).toHaveURL('/catalogo/ingenieria');
  await seleccionado(frente, true);
  await aside.getByRole('button', { name: 'Volver al menú principal', exact: true }).click();
  await expect(page).toHaveURL('/');
  await expect(gobierno).not.toHaveClass(/opcion--activa/);
  await page.goBack();
  await expect(page).toHaveURL('/catalogo/ingenieria');
  await seleccionado(gobierno, true);
  await aside.getByRole('button', { name: 'Gobierno de Datos', exact: true }).click();
  await expect(aside.locator('.opcion--activa')).toHaveCount(0);
  await expect(page).toHaveURL(/\/catalogo\/ingenieria$/);
  await page.getByRole('link', { name: 'Volver a Frente de proyectos', exact: true }).click();
  await page.getByRole('link', { name: 'Volver a Gobierno de prueba', exact: true }).click();
  await page.getByRole('link', { name: 'Volver al inicio', exact: true }).click();
  await expect(aside.getByRole('link', { name: 'Base de conocimientos', exact: true })).toBeVisible();
  await expect(aside.locator('.indicador-rama')).toHaveCount(0);
  await expect(aside.locator('.grupo.opcion--activa')).toHaveCount(0);
  await page.getByRole('link', { name: 'Ver Gobierno de prueba', exact: true }).click();
  await page.getByRole('link', { name: 'Explorar Frente de proyectos', exact: true }).click();
  await page.getByRole('link', { name: 'Explorar Subfrente de ingeniería', exact: true }).click();
  await page.getByRole('link', { name: 'Abrir Planeación de prueba', exact: true }).click();
  await expect(aside.getByRole('link', { name: 'Resumen del MF', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(aside.getByRole('link', { name: 'Base de conocimientos', exact: true })).toHaveCount(0);
  await aside.getByRole('link', { name: 'Inicio', exact: true }).click();
  await expect(gobierno).toBeVisible();
  await expect(gobierno).not.toHaveClass(/opcion--activa/);
  await expect(aside.locator('.indicador-rama')).toHaveCount(0);
});

test('en móvil, Volver desde el catálogo muestra el gobierno y cierra el menú', async ({ page }) => {
  await prepararSeleccion(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/catalogo/proyectos');
  const aside = page.locator('app-sidebar');
  await page.getByRole('button', { name: 'Abrir menú de aplicaciones', exact: true }).click();
  await aside.getByRole('button', { name: 'Gobierno de prueba', exact: true }).click();
  await aside.getByRole('button', { name: 'Frente de proyectos', exact: true }).click();
  await aside.getByRole('button', { name: 'Volver a Gobierno de prueba', exact: true }).click();
  await expect(page).toHaveURL('/catalogo/pruebas');
  await expect(page.locator('.estructura')).not.toHaveClass(/estructura--menu-abierto/);
  await expect(page.getByRole('main').getByRole('heading', { name: 'Gobierno de prueba', exact: true })).toBeVisible();
});

test('selección y punto conservan claro, oscuro y móvil sin cambiar el nivel del aside', async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  await prepararSeleccion(page);
  for (const ancho of [1440, 390, 320])
    for (const tema of ['claro', 'oscuro'] as const) {
      await page.setViewportSize({ width: ancho, height: 900 });
      await page.goto('/');
      await expect(page.getByRole('heading', { name: 'Bienvenidos al Portal de Datos', exact: true })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Ver Gobierno de prueba', exact: true })).toBeVisible();
      const movil = ancho < 768,
        aside = page.locator('app-sidebar');
      const abrir = () => page.getByRole('button', { name: 'Abrir menú de aplicaciones', exact: true }).click();
      const cerrar = () => aside.getByRole('button', { name: 'Cerrar menú de aplicaciones', exact: true }).click();
      if (movil) await abrir();
      const cambiar = aside.getByRole('button', { name: `Cambiar a tema ${tema}`, exact: true });
      if (await cambiar.count()) await cambiar.click();
      if (movil) await cerrar();
      await page.getByRole('link', { name: 'Ver Gobierno de prueba', exact: true }).click();
      await page.getByRole('link', { name: 'Explorar Frente de proyectos', exact: true }).click();
      if (movil) await abrir();
      const gobierno = aside.getByRole('button', { name: 'Gobierno de prueba', exact: true });
      await seleccionado(gobierno, true);
      await expect(aside.getByRole('button', { name: 'Gobierno de Datos', exact: true })).toBeVisible();
      await gobierno.click();
      await seleccionado(aside.getByRole('button', { name: 'Frente de proyectos', exact: true }), true);
      await expect(aside.getByRole('button', { name: 'Frente de operaciones', exact: true })).not.toHaveClass(/opcion--activa/);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.screenshot({
        path: testInfo.outputPath(`seleccion-${tema}-${ancho}.png`),
        animations: 'disabled',
      });
      if (movil) await cerrar();
      await expect(page).toHaveURL(/\/catalogo\/proyectos$/);
    }
});

test('el panel colapsado presenta las mismas marcas sin expandir el ancho', async ({ page }) => {
  await prepararSeleccion(page);
  await page.goto('/catalogo/proyectos');
  await page.getByRole('button', { name: 'Contraer menú', exact: true }).click();
  await page.getByRole('button', { name: 'Aplicaciones', exact: true }).focus();
  await page.keyboard.press('ArrowRight');
  const panel = page.getByRole('region', { name: 'Navegación de aplicaciones', exact: true });
  await seleccionado(panel.getByRole('button', { name: 'Gobierno de prueba', exact: true }), true);
  await panel.getByRole('button', { name: 'Gobierno de prueba', exact: true }).click();
  await seleccionado(panel.getByRole('button', { name: 'Frente de proyectos', exact: true }), true);
  await expect(page.locator('app-sidebar')).toHaveCSS('width', '76px');
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await expect(page).toHaveURL(/\/catalogo\/proyectos$/);
});

test('un MF fallido conserva la selección y el punto del catálogo central hasta abrir un montaje válido', async ({ page }) => {
  await prepararSeleccion(page);
  await page.route('**/mf/planeacion/remoteEntry.json', (ruta) => ruta.fulfill({ status: 404, body: 'No disponible' }));
  await page.goto('/');
  await page.getByRole('link', { name: 'Ver Gobierno de prueba', exact: true }).click();
  await page.getByRole('link', { name: 'Explorar Frente de proyectos', exact: true }).click();
  await page.getByRole('link', { name: 'Explorar Subfrente de ingeniería', exact: true }).click();
  await page.getByRole('link', { name: 'Abrir Planeación de prueba', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'No pudimos abrir Planeación de prueba', exact: true })).toBeVisible();
  const aside = page.locator('app-sidebar');
  await seleccionado(aside.getByRole('button', { name: 'Gobierno de prueba', exact: true }), true);
  await aside.getByRole('button', { name: 'Gobierno de prueba', exact: true }).click();
  await seleccionado(aside.getByRole('button', { name: 'Frente de proyectos', exact: true }), true);
  await aside.getByRole('button', { name: 'Frente de proyectos', exact: true }).click();
  await seleccionado(aside.getByRole('button', { name: 'Subfrente de ingeniería', exact: true }), true);
  await aside.getByRole('button', { name: 'Subfrente de ingeniería', exact: true }).click();
  const app = aside.getByRole('link', { name: 'Planeación de prueba', exact: true });
  await expect(app).not.toHaveClass(/opcion--activa/);
  await page.getByRole('button', { name: 'Reintentar', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'No pudimos abrir Planeación de prueba', exact: true })).toBeVisible();
  await expect(app).toBeVisible();
  await aside.getByRole('button', { name: 'Ver menú de Frente de proyectos', exact: true }).click();
  await seleccionado(aside.getByRole('button', { name: 'Subfrente de ingeniería', exact: true }), true);
});
