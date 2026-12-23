import { expect, test, type Page } from '@playwright/test';
import { CATALOGO_JERARQUIA } from './fixtures/catalogo-jerarquia.fixture';
import { apariencia, estabilizar } from './fixtures/estilos.fixture';
import { GOBIERNOS_PRUEBA, prepararCatalogo, prepararPortal, RUTA_CATALOGO_API } from './fixtures/portal.fixture';

/** El cambio de tema pasa por el control real, también cuando está dentro del drawer móvil. */
async function cambiarTema(page: Page, tema: 'claro' | 'oscuro'): Promise<void> {
  const valor = tema === 'claro' ? 'light' : 'dark';
  if ((await page.locator('html').getAttribute('data-caos-theme')) === valor) return;
  const movil = page.viewportSize()!.width < 768;
  if (movil) await page.getByRole('button', { name: 'Abrir menú de aplicaciones', exact: true }).click();
  const sidebar = page.locator('app-sidebar');
  await sidebar.getByRole('button', { name: `Cambiar a tema ${tema}`, exact: true }).click();
  if (movil) await sidebar.getByRole('button', { name: 'Cerrar menú de aplicaciones', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-caos-theme', valor);
}
/** Verifica el ancho total del documento y los dos extremos de cada tarjeta de Inicio. */
async function sinDesbordamiento(page: Page): Promise<void> {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(
    await page.locator('main .tarjeta').evaluateAll((nodos) =>
      nodos.every((n) => {
        const caja = n.getBoundingClientRect();
        return caja.left >= 0 && caja.right <= innerWidth + 1;
      }),
    ),
  ).toBe(true);
}

test('el gobierno con una única aplicación habilitada abre el MF sin niveles intermedios', async ({ page }) => {
  await prepararPortal(page);
  const remotos: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/mf/')) remotos.push(r.url());
  });
  await page.goto('/');
  const inicio = page.locator('main');
  const acceso = inicio.getByRole('link', { name: 'Abrir Gobierno de prueba, Planeación de prueba', exact: true });
  await expect(acceso).toHaveAttribute('href', '/aplicaciones/planeacion');
  await expect(inicio.getByRole('link', { name: 'Ver 1 aplicación', exact: true })).toBeVisible();
  await expect(inicio.getByText('MF deshabilitado')).toHaveCount(0);
  expect(remotos).toEqual([]);
  await acceso.click();
  await expect(page.getByRole('heading', { name: 'Aplicación de prueba' })).toBeVisible();
  await expect(page.locator('app-sidebar .opciones .opcion')).toHaveCount(2);
  expect(remotos.length).toBeGreaterThan(0);
  await page.goBack();
  await expect(acceso).toBeVisible();
  await expect(page.locator('app-sidebar').getByRole('link', { name: 'Planeación de prueba', exact: true })).toBeVisible();
  await expect(page.locator('app-sidebar').getByRole('link', { name: 'Resumen del MF', exact: true })).toHaveCount(0);
});

test('el buscador y el listado usan el mismo catálogo sin descargar MF hasta pulsar Enter', async ({ page }) => {
  await prepararPortal(page);
  await prepararCatalogo(page, CATALOGO_JERARQUIA);
  const solicitudes: string[] = [];
  page.on('request', (r) => solicitudes.push(r.url()));
  const inicio = page.locator('main');
  await page.goto('/inicio');
  await inicio.getByRole('link', { name: 'Ver 19 aplicaciones' }).click();
  await expect(page).toHaveURL('/aplicaciones');
  await expect(page).toHaveTitle('Todas las aplicaciones · DATOS');
  await expect(inicio.getByRole('heading', { name: 'Todas las aplicaciones' })).toBeFocused();
  await expect(inicio.locator('.grupo')).toHaveCount(3);
  await expect(inicio.locator('.tarjeta')).toHaveCount(19);
  await page.keyboard.press('Control+k');
  const campo = inicio.getByRole('searchbox');
  await expect(campo).toBeFocused();
  await campo.fill('inexistente');
  await expect(inicio.getByText('No encontramos esa aplicación')).toBeVisible();
  await expect(campo).toBeFocused();
  await campo.press('Escape');
  await expect(inicio.locator('.tarjeta')).toHaveCount(19);
  await campo.fill('gestion planeacion');
  await expect(inicio.locator('.tarjeta')).toHaveCount(1);
  await expect(inicio.locator('.tarjeta p')).toHaveText('Gobierno de Procesos / Frentes de gestión de proyectos');
  expect(solicitudes.filter((url) => url.includes('/mf/'))).toEqual([]);
  await campo.press('Enter');
  await expect(page.getByRole('heading', { name: 'Aplicación de prueba' })).toBeVisible();
  expect(solicitudes.filter((url) => url === RUTA_CATALOGO_API)).toHaveLength(1);
});

test('la jerarquía de prueba conserva gobierno, frentes, regresos e historial sin precargar MF', async ({ page }) => {
  await prepararCatalogo(page, CATALOGO_JERARQUIA);
  const errores: string[] = [],
    remotos: string[] = [];
  page.on('pageerror', (e) => errores.push(e.message));
  page.on('request', (r) => {
    if (r.url().includes('/mf/')) remotos.push(r.url());
  });
  await page.goto('/');
  const inicio = page.locator('main'),
    sidebar = page.locator('app-sidebar');
  const gobierno = inicio.getByRole('link', { name: 'Ver Gobierno de Procesos', exact: true });
  await expect(gobierno).toHaveAttribute('href', '/catalogo/procesos');
  await sidebar.getByRole('button', { name: 'Gobierno de Datos', exact: true }).click();
  await expect(sidebar.locator('.opciones')).toContainText('Herramienta de gobierno de datos');
  const opcionesAside = await sidebar.locator('.opciones').innerText();
  await gobierno.focus();
  await page.keyboard.press('Enter');
  await expect(inicio.getByRole('heading', { name: 'Gobierno de Procesos' })).toBeFocused();
  await expect(page).toHaveTitle('Gobierno de Procesos · DATOS');
  await expect(inicio.locator('.gobiernos')).toHaveCount(0);
  expect(await sidebar.locator('.opciones').innerText()).toBe(opcionesAside);
  await expect(inicio.locator("a.tarjeta[href^='/catalogo/']")).toHaveCount(1);
  await expect(inicio.locator("a.tarjeta[href^='/aplicaciones/']")).toHaveCount(1);
  await expect(inicio.getByRole('link', { name: 'Abrir Frente Gestión de procesos', exact: true })).toBeVisible();
  const volverInicio = inicio.getByRole('link', { name: 'Volver al inicio', exact: true });
  const cajaVolver = await volverInicio.boundingBox(),
    cajaTitulo = await inicio.locator('h1').boundingBox();
  expect(cajaVolver!.y + cajaVolver!.height).toBeLessThanOrEqual(cajaTitulo!.y);
  await expect(inicio.locator('.volver')).toHaveCount(1);
  await inicio.getByRole('link', { name: 'Explorar Frentes de gestión de proyectos', exact: true }).click();
  await expect(page).toHaveURL(/\/catalogo\/frentes-de-gestion$/);
  await expect(page).toHaveTitle('Frentes de gestión de proyectos · DATOS');
  await expect(inicio.getByRole('heading', { name: 'Frentes de gestión de proyectos', exact: true })).toBeFocused();
  await expect(inicio.locator("a.tarjeta[href^='/aplicaciones/']")).toHaveCount(10);
  await expect(inicio.locator("a.tarjeta[href^='/catalogo/']")).toHaveCount(0);
  const volver = inicio.getByRole('link', { name: 'Volver a Gobierno de Procesos', exact: true });
  await expect(volver).toHaveAttribute('href', '/catalogo/procesos');
  const posicion = await volver.boundingBox(),
    titulo = await inicio.locator('h1').boundingBox();
  expect(posicion!.y + posicion!.height).toBeLessThanOrEqual(titulo!.y);
  const url = page.url();
  expect(await sidebar.locator('.opciones').innerText()).toBe(opcionesAside);
  await sidebar.getByRole('button', { name: 'Volver al menú principal', exact: true }).click();
  await expect(sidebar.getByRole('group', { name: 'Opciones del menú principal', exact: true })).toBeVisible();
  await expect(page).toHaveURL('/');
  await expect(inicio.locator('.card-gobierno').first()).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(url);
  await sidebar.getByRole('button', { name: 'Gobierno TI', exact: true }).click();
  await expect(sidebar.getByRole('link', { name: 'Catálogo de aplicativos', exact: true })).toBeVisible();
  await expect(page).toHaveURL(url);
  await expect(inicio.locator("a.tarjeta[href^='/aplicaciones/']")).toHaveCount(10);
  await volver.click();
  await expect(inicio.locator("a.tarjeta[href^='/catalogo/']")).toHaveCount(1);
  await expect(sidebar.getByRole('link', { name: 'Catálogo de aplicativos', exact: true })).toBeVisible();
  await page.goBack();
  await expect(inicio.locator("a.tarjeta[href^='/aplicaciones/']")).toHaveCount(10);
  await page.goForward();
  await expect(inicio.locator("a.tarjeta[href^='/catalogo/']")).toHaveCount(1);
  await volverInicio.click();
  await expect(inicio.locator('.card-gobierno').first()).toBeVisible();
  await expect(sidebar.getByRole('link', { name: 'Catálogo de aplicativos', exact: true })).toBeVisible();
  await sidebar.getByRole('link', { name: 'Inicio', exact: true }).click();
  await expect(sidebar.getByRole('button', { name: 'Gobierno de Datos', exact: true })).toBeVisible();
  expect(remotos).toEqual([]);
  expect(errores).toEqual([]);
});

test('Productos conserva su posición en Gobierno de Datos y vuelve a su padre incluso al recargar', async ({ page }) => {
  await prepararCatalogo(page, CATALOGO_JERARQUIA);
  const inicio = page.locator('main');
  const datos = CATALOGO_JERARQUIA.find((grupo) => grupo.id === 'datos')!;
  await page.goto('/inicio');
  await inicio.getByRole('link', { name: 'Ver Gobierno de Datos', exact: true }).click();
  await expect(page).toHaveURL('/catalogo/datos');
  await expect(inicio.locator('.tarjeta h2')).toHaveText(datos.hijos.map((hijo) => hijo.etiqueta));
  await expect(inicio.locator('.tarjeta').first().locator('p')).toHaveText(datos.hijos[0]!.descripcion);
  await inicio.getByRole('link', { name: 'Explorar Productos de datos', exact: true }).click();
  await expect(page).toHaveURL('/catalogo/productos-de-datos');
  await expect(inicio.locator('.tarjeta')).toHaveCount(5);
  await page.reload();
  const volver = inicio.getByRole('link', { name: 'Volver a Gobierno de Datos', exact: true });
  await expect(volver).toHaveAttribute('href', '/catalogo/datos');
  await volver.click();
  await expect(page).toHaveURL('/catalogo/datos');
  await inicio.getByRole('link', { name: 'Volver al inicio', exact: true }).click();
  await expect(inicio.getByRole('heading', { name: 'Bienvenidos al Portal de Datos' })).toBeVisible();
  await page.goto('/catalogo');
  await expect(inicio.getByRole('heading', { name: 'Todas las aplicaciones' })).toBeVisible();
  await expect(inicio.locator('.tarjeta')).toHaveCount(19);
});

test('los gobiernos adicionales respetan el orden del BFF y las aplicaciones conservan sus textos originales', async ({ page }) => {
  const [grupo] = GOBIERNOS_PRUEBA;
  const [aplicacion] = grupo.hijos;
  const administracion = {
    ...aplicacion,
    id: 'administracion',
    etiqueta: 'Administración del sistema',
    descripcion: 'Administra los catálogos y las aplicaciones del portal.',
    url: '/mf/administracion/remoteEntry.json',
  };
  const configuracion = {
    ...grupo,
    id: 'configuracion',
    etiqueta: 'Configuración',
    hijos: [administracion, { ...aplicacion, id: 'auditoria', etiqueta: 'Auditoría', url: '/mf/auditoria/remoteEntry.json' }],
  };
  const soporte = {
    ...grupo,
    id: 'soporte',
    etiqueta: 'Soporte',
    hijos: [{ ...aplicacion, id: 'ayuda', etiqueta: 'Ayuda', url: '/mf/ayuda/remoteEntry.json' }],
  };
  const gobiernos = [soporte, ...CATALOGO_JERARQUIA, configuracion];
  await prepararCatalogo(page, gobiernos);
  await page.goto('/');
  const inicio = page.locator('main');
  await expect(inicio.locator('.card-gobierno h2')).toHaveText(gobiernos.map((gobierno) => gobierno.etiqueta));
  await expect(inicio.locator('.gobiernos .card-gobierno')).toHaveCount(4);
  const extra = inicio.locator('.otros .card-gobierno');
  await expect(extra).toHaveAttribute('href', '/catalogo/configuracion');
  await extra.click();
  const tarjeta = inicio.locator('a[href="/aplicaciones/administracion"]');
  await expect(tarjeta.locator('h2')).toHaveText(administracion.etiqueta);
  await expect(tarjeta.locator('p')).toHaveText(administracion.descripcion);
});

test('la portada respeta la jerarquía del BFF en ambos temas, escritorio, tablet y móvil', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await prepararCatalogo(page, CATALOGO_JERARQUIA);
  const errores: string[] = [],
    remotos: string[] = [];
  page.on('pageerror', (e) => errores.push(e.message));
  page.on('request', (r) => {
    if (r.url().includes('/mf/')) remotos.push(r.url());
  });
  const inicio = page.locator('main');
  for (const tema of ['claro', 'oscuro'] as const) {
    for (const ancho of [1440, 1024, 768, 390, 320]) {
      await page.setViewportSize({ width: ancho, height: ancho < 768 ? 844 : 900 });
      await page.goto('/');
      await expect(inicio.getByRole('heading', { name: 'Bienvenidos al Portal de Datos' })).toBeVisible();
      await cambiarTema(page, tema);
      await sinDesbordamiento(page);
      await expect(inicio.locator('.card-gobierno h2')).toHaveText(CATALOGO_JERARQUIA.map((gobierno) => gobierno.etiqueta));
      await expect(inicio.locator('.card-gobierno').first()).toHaveAttribute('href', '/catalogo/procesos');
      await expect(inicio.locator('.otros')).toHaveCount(0);
      const desvios = await inicio.locator('.gobiernos').evaluate((contenedor) => {
        const grupo = contenedor.getBoundingClientRect();
        const centro = grupo.left + grupo.width / 2;
        const filas = new Map<number, DOMRect[]>();
        for (const tarjeta of contenedor.querySelectorAll('.card-gobierno')) {
          const caja = tarjeta.getBoundingClientRect();
          const fila = Math.round(caja.top);
          filas.set(fila, [...(filas.get(fila) ?? []), caja]);
        }
        return Array.from(filas.values(), (fila) => {
          const izquierda = Math.min(...fila.map((caja) => caja.left));
          const derecha = Math.max(...fila.map((caja) => caja.right));
          return Math.abs((izquierda + derecha) / 2 - centro);
        });
      });
      expect(desvios.every((desvio) => desvio <= 1)).toBe(true);
      await page.evaluate(async () => document.fonts.ready);
      expect(await page.evaluate(() => document.fonts.check('400 16px Prospero') && document.fonts.check('600 16px Prospero'))).toBe(true);
      await expect
        .poll(() => inicio.locator('.circuito img').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
        .toBe(true);
      await page.mouse.move(0, 0);
      await page.screenshot({
        path: testInfo.outputPath(`portada-${tema}-${ancho}.png`),
        fullPage: true,
        animations: 'disabled',
      });
      await page.goto('/catalogo/datos');
      await expect(inicio.locator("a.tarjeta[href^='/catalogo/']")).toHaveCount(1);
      await expect(inicio.locator("a.tarjeta[href^='/aplicaciones/']")).toHaveCount(2);
      await expect(inicio.locator('.card-gobierno')).toHaveCount(0);
      await sinDesbordamiento(page);
      await page.mouse.move(0, 0);
      await page.screenshot({
        path: testInfo.outputPath(`gobierno-${tema}-${ancho}.png`),
        fullPage: true,
        animations: 'disabled',
      });
      await inicio.getByRole('link', { name: 'Explorar Productos de datos', exact: true }).click();
      await expect(inicio.getByRole('heading', { name: 'Productos de datos', exact: true })).toBeVisible();
      await expect(inicio.locator("a.tarjeta[href^='/aplicaciones/']")).toHaveCount(5);
      await sinDesbordamiento(page);
      const volver = inicio.getByRole('link', { name: 'Volver a Gobierno de Datos', exact: true });
      if (ancho < 768) {
        await expect(volver.locator('span')).toBeVisible();
        const caja = await volver.boundingBox();
        expect(caja!.width).toBeGreaterThanOrEqual(44);
        expect(caja!.height).toBeGreaterThanOrEqual(44);
      }
      await page.mouse.move(0, 0);
      await page.screenshot({
        path: testInfo.outputPath(`frente-${tema}-${ancho}.png`),
        fullPage: true,
        animations: 'disabled',
      });
      await volver.click();
      await expect(inicio.locator("a.tarjeta[href^='/catalogo/']")).toHaveCount(1);
      await inicio.getByRole('link', { name: 'Volver al inicio', exact: true }).click();
      await expect(inicio.getByRole('heading', { name: 'Bienvenidos al Portal de Datos' })).toBeVisible();
    }
  }
  await page.goto('/catalogo/productos-de-datos');
  await page.reload();
  await expect(inicio.getByRole('heading', { name: 'Productos de datos' })).toBeVisible();
  await expect(inicio.locator("a.tarjeta[href^='/aplicaciones/']")).toHaveCount(5);
  expect(remotos).toEqual([]);
  expect(errores).toEqual([]);
});

test('un subfrente profundo conserva su gobierno y el regreso al padre real', async ({ page }) => {
  await prepararPortal(page);
  /** Crea una rama del escenario de subfrentes para comprobar el regreso al padre inmediato. */
  const grupo = (id: string, etiqueta: string, hijos: unknown[]) => ({
    id,
    etiqueta,
    descripcion: 'Espacio del escenario.',
    tipo: 'catalogo',
    activo: true,
    icono: 'blocks',
    hijos,
  });
  await prepararCatalogo(page, [
    grupo('pruebas', 'Gobierno de prueba', [
      grupo('frente', 'Frente del escenario', [
        grupo('subfrente', 'Etapa de planeación', [
          {
            id: 'planeacion',
            etiqueta: 'Planeación',
            descripcion: 'Aplicación del escenario.',
            tipo: 'microfrontend',
            activo: true,
            icono: 'file',
            url: '/mf/planeacion/remoteEntry.json',
          },
        ]),
      ]),
    ]),
  ]);
  await page.goto('/catalogo/subfrente');
  const inicio = page.locator('main');
  await expect(inicio.locator('h1')).toHaveCount(1);
  await expect(inicio.getByRole('heading', { name: 'Etapa de planeación', exact: true })).toBeVisible();
  await expect(inicio.locator("a.tarjeta[href^='/aplicaciones/']")).toHaveCount(1);
  await inicio.getByRole('link', { name: 'Volver a Frente del escenario', exact: true }).click();
  await expect(inicio.getByRole('link', { name: 'Abrir Etapa de planeación, Planeación', exact: true })).toHaveAttribute(
    'href',
    '/aplicaciones/planeacion',
  );
});

test('un contexto desconocido ofrece volver solo si quedan aplicaciones disponibles', async ({ page }) => {
  await prepararPortal(page);
  await page.goto('/catalogo/retirado');
  const inicio = page.locator('main');
  await expect(inicio.getByRole('heading', { name: 'Este espacio no está disponible' })).toBeVisible();
  await inicio.getByRole('button', { name: 'Volver al inicio', exact: true }).click();
  await expect(inicio.locator('.card-gobierno')).toHaveCount(1);
  await prepararCatalogo(page, [{ ...GOBIERNOS_PRUEBA[0], activo: false }]);
  await page.goto('/catalogo/pruebas');
  await expect(inicio.getByRole('heading', { name: 'No tienes aplicaciones asignadas', level: 1 })).toBeVisible();
  await expect(inicio.locator('button, a, app-bienvenida-inicio')).toHaveCount(0);
});

test('sin accesos centra un único estado y conserva Inicio, perfil y campana en ambos temas y móvil', async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  await prepararCatalogo(page, []);
  await page.goto('/inicio');
  const inicio = page.locator('main');
  const titulo = inicio.getByRole('heading', { name: 'No tienes aplicaciones asignadas', level: 1 });
  const descripcion = inicio.locator('.conecta-estado__descripcion');
  const sidebar = page.locator('app-sidebar');
  await expect(titulo).toBeVisible();
  await expect(descripcion).toContainText('comunícate con el administrador de la plataforma');
  await expect(inicio.locator('button, a, app-bienvenida-inicio')).toHaveCount(0);
  await expect(page.locator('app-estado-contenido')).toHaveCount(1);
  for (const ancho of [1440, 390, 320]) {
    await page.setViewportSize({ width: ancho, height: ancho === 320 ? 568 : 844 });
    for (const tema of ['claro', 'oscuro'] as const) {
      await cambiarTema(page, tema);
      if (ancho < 768) await page.getByRole('button', { name: 'Abrir menú de aplicaciones' }).click();
      await expect(sidebar.locator('nav > *')).toHaveCount(1);
      await expect(sidebar.getByRole('link', { name: 'Inicio', exact: true })).toHaveAttribute('aria-current', 'page');
      if (ancho < 768) await sidebar.getByRole('button', { name: 'Cerrar menú de aplicaciones' }).click();
      await estabilizar(sidebar);
      await expect(page).toHaveURL('/inicio');
      await expect(page.locator('#campana-notificaciones')).toBeEnabled();
      await expect(page.getByRole('button', { name: 'Abrir menú de perfil' })).toBeEnabled();
      await sinDesbordamiento(page);
      for (const texto of [titulo, descripcion]) expect((await apariencia(texto)).contraste).toBeGreaterThanOrEqual(4.5);
      const area = (await inicio.boundingBox())!;
      const icono = (await inicio.locator('.conecta-estado__ilustracion').boundingBox())!;
      const fin = (await descripcion.boundingBox())!;
      expect(Math.abs(icono.x + icono.width / 2 - (area.x + area.width / 2))).toBeLessThanOrEqual(1);
      expect(Math.abs((icono.y + fin.y + fin.height) / 2 - (area.y + area.height / 2))).toBeLessThanOrEqual(1);
      expect(fin.y + fin.height).toBeLessThanOrEqual(page.viewportSize()!.height);
      await page.screenshot({ path: testInfo.outputPath(`sin-accesos-${tema}-${ancho}.png`), animations: 'disabled' });
    }
  }
});
