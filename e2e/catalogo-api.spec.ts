import { expect, test, type Route } from '@playwright/test';
import { GOBIERNOS_PRUEBA, prepararCatalogo, prepararPortal, respuestaCatalogo, RUTA_CATALOGO_API } from './fixtures/portal.fixture';

test('el portal usa la misma consulta al explorar catálogos y al recuperar el foco', async ({ page }) => {
  await prepararPortal(page);
  const solicitudes: string[] = [];
  page.on('request', (solicitud) => solicitudes.push(solicitud.url()));
  await page.goto('/');
  const gobierno = page.getByRole('link', { name: 'Ver 1 aplicación', exact: true });
  await expect(gobierno).toBeVisible();
  await gobierno.click();
  await expect(page.getByRole('link', { name: 'Abrir Planeación de prueba', exact: true })).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await page.getByRole('link', { name: 'Volver al inicio', exact: true }).click();
  await expect(gobierno).toBeVisible();
  expect(solicitudes.filter((url) => url === RUTA_CATALOGO_API)).toHaveLength(1);
  expect(solicitudes.filter((url) => /\/config\/.*\.json(?:$|\?)/.test(url))).toEqual([]);
  expect(solicitudes.filter((url) => url.includes('/mf/'))).toEqual([]);
});

test('una respuesta 200 sin gobiernos conserva la sesión sin reintentar ni descargar remotos', async ({ page }) => {
  await prepararCatalogo(page, []);
  const remotos: string[] = [];
  page.on('request', (solicitud) => {
    if (solicitud.url().includes('/mf/')) remotos.push(solicitud.url());
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'No tienes aplicaciones asignadas', level: 1 })).toBeVisible();
  await expect(page).toHaveURL('/');
  await expect(page.locator('app-sidebar nav > *')).toHaveCount(1);
  await expect(page.locator('app-sidebar nav .inicio')).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('app-bienvenida-inicio')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Reintentar', exact: true })).toHaveCount(0);
  await expect(page.locator('main .card-gobierno')).toHaveCount(0);
  expect(remotos).toEqual([]);
});

test('la URL directa espera el único GET inicial del Shell antes de montar el remoto', async ({ page }) => {
  await prepararPortal(page);
  let recibir: (ruta: Route) => void = () => undefined;
  const solicitud = new Promise<Route>((resolver) => {
    recibir = resolver;
  });
  await page.route(RUTA_CATALOGO_API, (ruta) => recibir(ruta));
  const eventos: string[] = [];
  let consultas = 0;
  page.on('request', (peticion) => {
    if (peticion.url() === RUTA_CATALOGO_API) consultas++;
    if (peticion.url().includes('/mf/')) eventos.push(peticion.url());
  });
  await page.goto('/aplicaciones/planeacion/detalle?origen=api#contenido');
  const ruta = await solicitud;
  expect(ruta.request().method()).toBe('GET');
  await expect(page.getByRole('heading', { name: 'Aplicación de prueba', exact: true })).toHaveCount(0);
  expect(eventos).toEqual([]);
  eventos.push('respuesta-catalogo');
  await ruta.fulfill({
    headers: { 'access-control-allow-origin': '*' },
    json: respuestaCatalogo(GOBIERNOS_PRUEBA),
  });
  await expect(page.getByRole('heading', { name: 'Aplicación de prueba', exact: true })).toBeVisible();
  await expect(page.getByTestId('contexto-mf')).toContainText('detalle?origen=api#contenido');
  expect(eventos[0]).toBe('respuesta-catalogo');
  expect(eventos.some((url) => url.includes('/mf/planeacion/remoteEntry.json'))).toBe(true);
  expect(eventos.some((url) => url.includes('/mf/planeacion/montar.mjs'))).toBe(true);
  expect(consultas).toBe(1);
});

test('la URL directa de un MF desconocido no descarga ningún remoto', async ({ page }) => {
  await prepararPortal(page);
  const remotos: string[] = [];
  page.on('request', (solicitud) => {
    if (solicitud.url().includes('/mf/')) remotos.push(solicitud.url());
  });
  await page.goto('/aplicaciones/desconocido/detalle');
  await expect(page.getByRole('heading', { name: 'Aplicación no disponible', exact: true })).toBeVisible();
  expect(remotos).toEqual([]);
  await expect(page.getByRole('link', { name: 'MF deshabilitado', exact: true })).toHaveCount(0);
});

test('al volver de un MF a Inicio se aplican los cambios del catálogo en una consulta', async ({ page }) => {
  await prepararPortal(page);
  let gobiernos: readonly unknown[] = GOBIERNOS_PRUEBA;
  let consultas = 0;
  await page.route(RUTA_CATALOGO_API, (ruta) => {
    consultas++;
    return ruta.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: respuestaCatalogo(gobiernos) });
  });
  await page.goto('/aplicaciones/planeacion/detalle');
  await expect(page.getByRole('heading', { name: 'Aplicación de prueba', exact: true })).toBeVisible();
  expect(consultas).toBe(1);
  gobiernos = [
    { ...GOBIERNOS_PRUEBA[0], etiqueta: 'Gobierno actualizado' },
    {
      ...GOBIERNOS_PRUEBA[0],
      id: 'nuevo',
      etiqueta: 'Gobierno nuevo',
      hijos: [{ ...GOBIERNOS_PRUEBA[0].hijos[0], id: 'nueva', etiqueta: 'Aplicación nueva' }],
    },
  ];
  await page.locator('app-sidebar').getByRole('link', { name: 'Inicio', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Abrir Gobierno actualizado, Planeación de prueba', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Abrir Gobierno nuevo, Aplicación nueva', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Abrir Gobierno de prueba, Planeación de prueba', exact: true })).toHaveCount(0);
  expect(consultas).toBe(2);
});

test('el historial vuelve al catálogo cargado sin consultar y desmonta el MF', async ({ page }) => {
  await prepararPortal(page);
  const remotos: string[] = [];
  let consultas = 0;
  page.on('request', (solicitud) => {
    if (solicitud.url() === RUTA_CATALOGO_API) consultas++;
    if (solicitud.url().includes('/mf/')) remotos.push(solicitud.url());
  });
  await page.goto('/catalogo/pruebas');
  await page.getByRole('link', { name: 'Abrir Planeación de prueba', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Aplicación de prueba', exact: true })).toBeVisible();
  await expect(page.locator('app-sidebar').getByRole('link', { name: 'Resumen del MF', exact: true })).toBeVisible();
  const descargasIniciales = remotos.length;
  await prepararCatalogo(page, [{ ...GOBIERNOS_PRUEBA[0], hijos: GOBIERNOS_PRUEBA[0].hijos.map((app) => ({ ...app, activo: false })) }]);
  await page.goBack();
  await expect(page).toHaveURL(/\/catalogo\/pruebas$/);
  await expect(page.getByRole('link', { name: 'Abrir Planeación de prueba', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Aplicación de prueba', exact: true })).toHaveCount(0);
  await expect(page.locator('app-sidebar').getByRole('link', { name: 'Resumen del MF', exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => (window as typeof window & { __mfPrueba: { desmontajes: number } }).__mfPrueba.desmontajes)).toBe(1);
  expect(remotos.length).toBe(descargasIniciales);
  expect(consultas).toBe(1);
});

test('abrir un MF usa el catálogo en memoria y volver a Inicio aplica los cambios de la API', async ({ page }) => {
  await prepararPortal(page);
  let consultas = 0;
  page.on('request', (solicitud) => {
    if (solicitud.url() === RUTA_CATALOGO_API) consultas++;
  });
  await page.goto('/catalogo/pruebas');
  const acceso = page.getByRole('link', { name: 'Abrir Planeación de prueba', exact: true });
  await expect(acceso).toBeVisible();
  await prepararCatalogo(page, []);
  await acceso.click();
  await expect(page.getByRole('heading', { name: 'Aplicación de prueba', exact: true })).toBeVisible();
  expect(consultas).toBe(1);
  await page.locator('app-sidebar').getByRole('link', { name: 'Inicio', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'No tienes aplicaciones asignadas', level: 1 })).toBeVisible();
  await expect(page.locator('app-bienvenida-inicio, app-sidebar app-estado-contenido, .mf-montaje')).toHaveCount(0);
  await expect(page.locator('app-sidebar nav > *')).toHaveCount(1);
  await expect(page.locator('app-sidebar').getByRole('button', { name: 'Gobierno de prueba', exact: true })).toHaveCount(0);
  expect(consultas).toBe(2);
});
