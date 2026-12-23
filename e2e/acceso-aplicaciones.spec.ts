import { expect, test, type Page } from '@playwright/test';
import { environment } from '../src/environments/environment.development';
import { prepararCatalogo, prepararPortal, RUTA_CATALOGO_API, RUTA_SESION_API } from './fixtures/portal.fixture';

const CORS_PRUEBA = { 'access-control-allow-origin': '*' };

/** Cuenta las solicitudes reales del Shell, incluidas las que ocurren durante una redirección. */
function registrarConsultas(page: Page): string[] {
  const consultas: string[] = [];
  page.on('request', (solicitud) => {
    if (solicitud.url().startsWith(`${environment.apiBaseUrl}/shell/`)) consultas.push(solicitud.url());
  });
  return consultas;
}

test('una sesión activa en Ingresar abre Inicio sin montar Login ni duplicar consultas', async ({ page }) => {
  await prepararPortal(page);
  const consultas = registrarConsultas(page);
  const remotos: string[] = [];
  page.on('request', (solicitud) => {
    if (solicitud.url() === environment.urlLoginMf) remotos.push(solicitud.url());
  });
  await page.goto('/ingresar');
  await expect(page).toHaveURL('/inicio');
  await expect(page).toHaveTitle('Inicio · DATOS');
  await expect(page.getByRole('heading', { name: 'Bienvenidos al Portal de Datos' })).toBeVisible();
  expect(remotos).toEqual([]);
  await page.locator('main a[href="/aplicaciones/planeacion"]').click();
  await expect(page.getByRole('heading', { name: 'Aplicación de prueba' })).toBeVisible();
  await expect(page).toHaveTitle('Planeación de prueba · DATOS');
  expect(consultas).toEqual([RUTA_SESION_API, RUTA_CATALOGO_API]);
});

test('reutiliza el catálogo autorizado al bloquear la URL de otro MF', async ({ page }) => {
  await prepararPortal(page);
  const consultas = registrarConsultas(page);
  const remotos: string[] = [];
  page.on('request', (solicitud) => {
    const { pathname } = new URL(solicitud.url());
    if (pathname.startsWith('/mf/')) remotos.push(pathname);
  });

  await page.goto('/inicio');
  const sidebar = page.locator('app-sidebar');
  await sidebar.getByRole('button', { name: 'Gobierno de prueba', exact: true }).click();
  await expect(sidebar.getByRole('link', { name: 'Planeación de prueba', exact: true })).toBeVisible();

  await page.evaluate(() => {
    history.pushState(null, '', '/aplicaciones/arquitectura/detalle');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  await expect(page).toHaveURL(/\/aplicacion-no-disponible$/);
  await expect(page).toHaveTitle('Aplicación no disponible · DATOS');
  await expect(page.getByRole('heading', { name: 'Aplicación no disponible', exact: true })).toBeVisible();
  expect(consultas).toEqual([RUTA_SESION_API, RUTA_CATALOGO_API]);
  expect(remotos).toEqual([]);
});

test('una sesión ausente impide cargar el layout, el catálogo y los remotos de negocio', async ({ page }) => {
  const consultas = registrarConsultas(page);
  await page.route(RUTA_SESION_API, (ruta) => ruta.fulfill({ status: 401, headers: CORS_PRUEBA }));
  const recursosPrivados: string[] = [];
  page.on('request', (solicitud) => {
    const { pathname } = new URL(solicitud.url());
    if (pathname.startsWith('/mf/planeacion/')) recursosPrivados.push(pathname);
  });

  await page.goto('/aplicaciones/planeacion');
  await expect(page).toHaveURL(/\/ingresar$/);
  await expect(page).toHaveTitle('Iniciar sesión · DATOS');
  expect(consultas).toEqual([RUTA_SESION_API]);
  await expect(page.locator('app-shell-layout')).toHaveCount(0);
  expect(recursosPrivados).toEqual([]);
});

test('una identidad sin acceso al portal no consulta el menú ni monta un MF al entrar por URL', async ({ page }) => {
  const consultas = registrarConsultas(page);
  await page.route(RUTA_SESION_API, (ruta) => ruta.fulfill({ status: 403, headers: CORS_PRUEBA }));
  await page.goto('/aplicaciones/planeacion');
  await expect(page).toHaveURL('/sesion-no-disponible');
  await expect(page.locator('app-shell-layout, .mf-montaje')).toHaveCount(0);
  expect(consultas).toEqual([RUTA_SESION_API]);
});

test('conserva el portal cerrado ante error de sesión y permite reintentar', async ({ page }) => {
  const consultas = registrarConsultas(page);
  await page.route(RUTA_SESION_API, (ruta) => ruta.fulfill({ status: 503, headers: CORS_PRUEBA }));
  await page.goto('/inicio');
  const estado = page.locator('app-ruta-no-encontrada');
  await expect(page).toHaveTitle('Sesión no disponible · DATOS');
  await expect(estado.getByRole('heading', { name: 'No pudimos verificar tu sesión' })).toBeVisible();
  await expect(page.locator('app-shell-layout')).toHaveCount(0);
  const inicioEstado = await estado.locator('.conecta-estado__ilustracion').boundingBox();
  const reintentar = estado.getByRole('button', { name: 'Reintentar', exact: true });
  const finEstado = await estado.getByRole('link', { name: 'Ir al inicio de sesión', exact: true }).boundingBox();
  const centro = (inicioEstado!.y + finEstado!.y + finEstado!.height) / 2;
  expect(Math.abs(centro - page.viewportSize()!.height / 2)).toBeLessThanOrEqual(1);

  await prepararCatalogo(page, []);
  await reintentar.click();
  await expect(page).toHaveURL(/\/inicio$/);
  await expect(page.getByRole('heading', { name: 'No tienes aplicaciones asignadas', level: 1 })).toBeVisible();
  expect(consultas).toEqual([RUTA_SESION_API, RUTA_SESION_API, RUTA_CATALOGO_API]);
});

test('permite ir a Ingresar desde el error de sesión', async ({ page }) => {
  const consultas = registrarConsultas(page);
  await page.route(RUTA_SESION_API, (ruta) => ruta.fulfill({ status: 503, headers: CORS_PRUEBA }));
  await page.goto('/inicio');
  await page.getByRole('link', { name: 'Ir al inicio de sesión', exact: true }).click();
  await expect(page).toHaveURL(/\/ingresar$/);
  await expect(page).toHaveTitle('Iniciar sesión · DATOS');
  expect(consultas).toEqual([RUTA_SESION_API]);
});

test('un 401 del menú en una URL directa abre Login sin repetir sesión ni descargar la aplicación', async ({ page }) => {
  await prepararPortal(page);
  const consultas = registrarConsultas(page);
  const remotos: string[] = [];
  page.on('request', (solicitud) => {
    if (solicitud.url().includes('/mf/planeacion/')) remotos.push(solicitud.url());
  });
  await page.route(RUTA_CATALOGO_API, (ruta) => ruta.fulfill({ status: 401, headers: CORS_PRUEBA }));
  await page.goto('/aplicaciones/planeacion');
  await expect(page).toHaveURL(/\/ingresar$/);
  await expect(page).toHaveTitle('Iniciar sesión · DATOS');
  expect(consultas).toEqual([RUTA_SESION_API, RUTA_CATALOGO_API]);
  expect(remotos).toEqual([]);
});

test('un 401 del catálogo al volver a Inicio retira el espacio privado', async ({ page }) => {
  await prepararPortal(page);
  const consultas = registrarConsultas(page);
  await page.goto('/aplicaciones/planeacion');
  await expect(page.getByRole('heading', { name: 'Aplicación de prueba', exact: true })).toBeVisible();
  await page.route(RUTA_CATALOGO_API, (ruta) => ruta.fulfill({ status: 401, headers: CORS_PRUEBA }));
  await page.getByRole('link', { name: 'Inicio', exact: true }).click();
  await expect(page).toHaveURL(/\/ingresar$/);
  await expect(page).toHaveTitle('Iniciar sesión · DATOS');
  expect(consultas).toEqual([RUTA_SESION_API, RUTA_CATALOGO_API, RUTA_CATALOGO_API]);
  await expect(page.locator('app-shell-layout')).toHaveCount(0);
});
