import { expect, test, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { TemaShell, type ModuloMicrofrontend } from '@inter/mf-contrato';
import { environment } from '../../src/environments/environment.development';
import { prepararPortal, RUTA_CATALOGO_API, RUTA_SESION_API } from '../fixtures/portal.fixture';

const directorio = resolve('../Angular_Conecta_Portal_Datos_Login_MF/dist/conecta-portal-datos-login-mf/browser');
if (!existsSync(resolve(directorio, 'remoteEntry.json'))) {
  throw new Error('Preparar el remoto: ejecutar npm run build:development en Angular_Conecta_Portal_Datos_Login_MF.');
}
const manifiesto = JSON.parse(readFileSync(resolve(directorio, 'remoteEntry.json'), 'utf8')) as {
  name: string;
  exposes: { key: string; outFileName: string }[];
};
const remoto = new URL(environment.urlLoginMf);
const prefijo = '/prueba-recursos/';
const tipos: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ttf': 'font/ttf',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
};
/** El login MF navega a la ruta relativa del host del Shell, que CloudFront envía a Kong. */
const rutaKong = '/datos/auth/login';

/**
 * Sirve el mismo artefacto de ingreso en su URL y bajo un prefijo. Las pruebas interceptan las solicitudes
 * externas para evitar el ingreso real.
 *
 * @param page Página en la que se interceptan las peticiones al remoto de ingreso.
 * @param fallarManifiesto Simula un fallo de la primera descarga para comprobar el reintento.
 */
async function servirRemoto(page: Page, fallarManifiesto = false) {
  let fallar = fallarManifiesto;
  await page.route(remoto.origin + '/**', async (ruta) => {
    const pathname = decodeURIComponent(new URL(ruta.request().url()).pathname);
    if (fallar && pathname === remoto.pathname) {
      fallar = false;
      await ruta.fulfill({
        status: 503,
        body: 'Remoto temporalmente no disponible',
        headers: { 'Access-Control-Allow-Origin': '*' },
      });
      return;
    }
    const relativa = pathname.startsWith(prefijo) ? pathname.slice(prefijo.length) : pathname.slice(new URL('.', remoto).pathname.length);
    const archivo = resolve(directorio, relativa);
    if (!archivo.startsWith(directorio + sep) || !existsSync(archivo)) {
      await ruta.fulfill({ status: 404, body: 'No existe' });
      return;
    }
    await ruta.fulfill({
      body: readFileSync(archivo),
      contentType: tipos[extname(archivo)] ?? 'application/octet-stream',
      headers: { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' },
    });
  });
}

test.beforeEach(async ({ page }) => {
  await page.route('https://**', (ruta) => ruta.abort('blockedbyclient'));
  await page.route(RUTA_SESION_API, (ruta) => ruta.fulfill({ status: 401, headers: { 'access-control-allow-origin': '*' } }));
});

test('usa el indicador único del Shell mientras descarga el ingreso público', async ({ page }) => {
  await servirRemoto(page);
  const manifiestoDisponible = Promise.withResolvers<void>();
  await page.route(remoto.href, async (ruta) => {
    await manifiestoDisponible.promise;
    await ruta.fallback();
  });

  await page.goto('/ingresar', { waitUntil: 'domcontentloaded' });
  const carga = page.getByRole('dialog', { name: 'Cargando información' });
  try {
    await expect(carga).toHaveCount(1);
    await expect(carga).toBeVisible();
    await expect(page.locator('app-acceso-page app-estado-contenido')).toHaveCount(0);
  } finally {
    manifiestoDisponible.resolve();
  }

  await expect(page.getByRole('button', { name: 'Iniciar sesión con Microsoft' })).toBeEnabled();
  await expect(carga).toHaveCount(0);
});

test('el ingreso independiente presenta el fallo de arranque y permite recargar', async ({ page }) => {
  await servirRemoto(page, true);
  await page.route(remoto.origin + '/', (ruta) =>
    ruta.fulfill({ body: readFileSync(resolve(directorio, 'index.html')), contentType: 'text/html' }),
  );
  await page.goto(remoto.origin + '/');
  const estado = page.locator('#error-arranque');
  await expect(estado.getByRole('heading', { name: 'No pudimos cargar el ingreso' })).toBeVisible();
  await expect(estado).toBeFocused();
  await estado.getByRole('button', { name: 'Recargar', exact: true }).click();
  await expect(page.locator('[data-mf="conecta-portal-datos-login"]')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Iniciar sesión con Microsoft' })).toBeEnabled();
  await expect(estado).toBeHidden();
});

for (const [ancho, alto] of [
  [320, 568],
  [390, 844],
  [568, 320],
  [600, 844],
  [740, 844],
  [760, 844],
  [761, 844],
  [1440, 900],
  [2560, 1080],
] as const) {
  for (const tema of ['light', 'dark']) {
    test(`monta el ingreso de Portal Datos a ${ancho} px en ${tema}`, async ({ page }) => {
      await page.setViewportSize({ width: ancho, height: alto });
      await page.addInitScript((valor) => {
        document.addEventListener('DOMContentLoaded', () => document.documentElement.setAttribute('data-caos-theme', valor), {
          once: true,
        });
      }, tema);
      await servirRemoto(page);
      const solicitudes: string[] = [];
      const errores: string[] = [];
      page.on('request', (r) => solicitudes.push(r.url()));
      page.on('pageerror', (e) => errores.push(e.message));
      await page.goto('/ingresar');
      const titulo = page.getByRole('heading', { name: 'PORTAL DATOS', exact: true });
      const boton = page.getByRole('button', { name: 'Iniciar sesión con Microsoft' });
      await expect(titulo).toBeVisible();
      await expect(titulo).toBeInViewport();
      await expect(boton).toBeEnabled();
      await expect(page.locator('[data-mf="conecta-portal-datos-login"]')).toHaveAttribute('data-caos-theme', tema);
      await expect(page.locator('[data-mf="conecta-portal-datos-login"][ng-version]')).toHaveCount(1);
      await expect(page.locator('app-shell-layout, app-sidebar, app-barra-superior')).toHaveCount(0);
      expect(solicitudes.some((url) => /\/config\/(?:indice|microfrontends\.schema|acceso)\.json/.test(url))).toBe(false);
      await expect(page).toHaveTitle('Iniciar sesión · DATOS');
      expect(solicitudes.filter((url) => url === RUTA_SESION_API)).toHaveLength(1);
      expect(solicitudes).not.toContain(RUTA_CATALOGO_API);
      expect(solicitudes.some((url) => new URL(url).pathname === rutaKong)).toBe(false);
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      expect(await page.locator('mf-acceso-page .portal').evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(alto);
      await expect(page.locator('mf-mapa-datos canvas')).toHaveCount(2);
      await expect(page.getByRole('button', { name: tema === 'dark' ? 'Activar tema claro' : 'Activar tema oscuro' })).toBeVisible();
      await expect(boton).toBeInViewport({ ratio: 1 });
      expect((await boton.boundingBox())?.height).toBeGreaterThanOrEqual(44);
      for (const imagen of await page.locator('[data-mf="conecta-portal-datos-login"] img').all()) {
        await expect.poll(() => imagen.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
      }
      expect(errores).toEqual([]);
      await page.screenshot({ path: test.info().outputPath('login-publico.png'), fullPage: true, animations: 'disabled' });
    });
  }
}

test('alterna el tema y pausa el mapa sin cambiar el documento ni navegar a Kong', async ({ page }) => {
  await servirRemoto(page);
  const salidas: string[] = [];
  page.on('request', (r) => {
    if (new URL(r.url()).pathname === rutaKong) salidas.push(r.url());
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/ingresar');
  const raiz = page.locator('[data-mf="conecta-portal-datos-login"]');
  await expect(raiz).toBeVisible();
  const global = await page.locator('html').getAttribute('data-caos-theme');
  const claro = global === 'light';
  await expect(raiz.getByRole('button', { name: 'Reproducir animación' })).toBeVisible();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const luces = raiz.locator('canvas').last();
  const fotograma = () => luces.evaluate((el) => (el as HTMLCanvasElement).toDataURL());
  await raiz.getByRole('button', { name: 'Pausar animación' }).click();
  const pausado = await fotograma();
  await page.evaluate(() => new Promise<void>((fin) => requestAnimationFrame(() => requestAnimationFrame(() => fin()))));
  expect((await fotograma()) === pausado).toBe(true);
  await raiz.getByRole('button', { name: 'Reproducir animación' }).click();
  await expect.poll(async () => (await fotograma()) !== pausado).toBe(true);
  await raiz.getByRole('button', { name: claro ? 'Activar tema oscuro' : 'Activar tema claro' }).click();
  await expect(raiz).toHaveAttribute('data-caos-theme', claro ? 'dark' : 'light');
  expect(await page.locator('html').getAttribute('data-caos-theme')).toBe(global);
  await expect(raiz.getByRole('button', { name: 'Iniciar sesión con Microsoft' })).toBeEnabled();
  await expect(page).toHaveURL(/\/ingresar$/);
  expect(salidas).toEqual([]);
});

test('reintenta una descarga fallida del remoto público', async ({ page }) => {
  await servirRemoto(page, true);
  await page.goto('/ingresar');
  await expect(page.getByRole('heading', { name: 'No pudimos abrir el ingreso' })).toBeVisible();
  await page.getByRole('button', { name: 'Reintentar', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Iniciar sesión con Microsoft' })).toBeVisible();
});

test('sale a Kong desde el teclado y permite el retorno controlado a /inicio', async ({ page, baseURL }) => {
  const kong = new URL(rutaKong, baseURL).href;
  await servirRemoto(page);
  let salidas = 0;
  await page.route(kong, async (ruta) => {
    salidas++;
    expect(ruta.request().method()).toBe('GET');
    await ruta.fulfill({ contentType: 'text/html', body: '<a href="' + baseURL + '/inicio">Retornar a DATOS</a>' });
  });
  await page.goto('/ingresar');
  const boton = page.getByRole('button', { name: 'Iniciar sesión con Microsoft' });
  await expect(boton).toBeVisible();
  expect(salidas).toBe(0);
  await boton.focus();
  await expect(boton).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(kong);
  expect(salidas).toBe(1);
  await prepararPortal(page);
  await page.getByRole('link', { name: 'Retornar a DATOS' }).click();
  await expect(page).toHaveURL(baseURL + '/inicio');
  await expect(page.locator('app-shell-layout')).toBeVisible();
  await expect(page.locator('app-sidebar')).toBeVisible();
  await expect(page.locator('[data-mf="conecta-portal-datos-login"]')).toHaveCount(0);
  await expect(page.locator('.avatar--sin-sesion')).toBeVisible();
});

test('actualiza la raíz del ingreso y evita remontarla al volver con sesión activa', async ({ page }) => {
  await servirRemoto(page);
  await page.goto('/ingresar');
  const raiz = page.locator('[data-mf="conecta-portal-datos-login"]');
  await expect(raiz).toBeVisible();
  const anterior = await raiz.elementHandle();
  if (!anterior) throw new Error('No apareció la raíz del login.');
  await page.evaluate(() => {
    history.pushState(null, '', '/ingresar?revision=1');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await page.evaluate(() => new Promise<void>((resolver) => requestAnimationFrame(() => resolver())));
  await expect(page).toHaveURL(/\/ingresar\?revision=1$/);
  await expect(page.getByRole('button', { name: 'Iniciar sesión con Microsoft' })).toBeEnabled();
  expect(await anterior.evaluate((el) => el === document.querySelector('[data-mf="conecta-portal-datos-login"]'))).toBe(true);
  await prepararPortal(page);
  await page.evaluate(() => {
    history.pushState(null, '', '/inicio');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await expect(page.locator('app-shell-layout')).toBeVisible();
  await expect(raiz).toHaveCount(0);
  expect(await anterior.evaluate((el) => el.isConnected)).toBe(false);
  await page.goBack();
  await expect(page).toHaveURL(/\/inicio$/);
  await expect(raiz).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Bienvenidos al Portal de Datos' })).toBeVisible();
  expect(await anterior.evaluate((el) => el.isConnected)).toBe(false);
  await anterior.dispose();
});

test('el contrato conserva raíz y tema, recursos bajo prefijo y limpieza independiente', async ({ page }) => {
  expect(manifiesto.name).toBe('conecta-portal-datos-login');
  expect(manifiesto.exposes.map((entrada) => entrada.key)).toEqual(['./montar']);
  await servirRemoto(page);
  await page.goto('/ingresar');
  const original = page.locator('[data-mf="conecta-portal-datos-login"]');
  await expect(original).toBeVisible();
  const raizOriginal = await original.elementHandle();
  const resultado = await page.evaluate(
    async ({ url, claro, oscuro }) => {
      const modulo = await (
        window as typeof window & {
          importShim(url: string): Promise<ModuloMicrofrontend>;
        }
      ).importShim(url);
      const contenedor = document.createElement('section');
      document.body.appendChild(contenedor);
      const temaGlobal = document.documentElement.getAttribute('data-caos-theme');
      const contexto = { mf: { id: 'conecta-portal-datos-login' }, rutaBase: '/ingresar', rutaActual: '/ingresar', tema: claro };
      const montaje = await modulo.montar(contenedor, contexto, {});
      try {
        await new Promise<void>((resolver) => requestAnimationFrame(() => resolver()));
        const raiz = contenedor.querySelector('[data-mf="conecta-portal-datos-login"]');
        if (!raiz) throw new Error('El segundo montaje no produjo una raíz Angular.');
        const imagenes = [...contenedor.querySelectorAll('img')];
        await Promise.all(imagenes.map((imagen) => imagen.decode()));
        const recursos = imagenes.map((imagen) => imagen.src);
        const lienzos = [...raiz.querySelectorAll('canvas')].map((lienzo) => lienzo.width);
        const actualizacion = montaje.actualizar({ ...contexto, tema: oscuro });
        const tema = raiz.getAttribute('data-caos-theme');
        const mismaRaiz = contenedor.querySelector('[data-mf="conecta-portal-datos-login"]') === raiz;
        const angular = raiz.hasAttribute('ng-version');
        montaje.desmontar();
        montaje.desmontar();
        const cerrada = montaje.actualizar(contexto);
        return {
          recursos,
          lienzos,
          tema,
          mismaRaiz,
          angular,
          sincrona: actualizacion === undefined,
          cerrada: cerrada === undefined,
          desconectada: !raiz.isConnected,
          vacio: contenedor.childElementCount === 0,
          temaGlobalIntacto: document.documentElement.getAttribute('data-caos-theme') === temaGlobal,
        };
      } finally {
        montaje.desmontar();
        contenedor.remove();
      }
    },
    { url: new URL(prefijo + manifiesto.exposes[0].outFileName, remoto).href, claro: TemaShell.Claro, oscuro: TemaShell.Oscuro },
  );
  expect(resultado.recursos).toHaveLength(2);
  for (const recurso of resultado.recursos) expect(recurso).toContain(remoto.origin + prefijo + 'brand/');
  expect(resultado.lienzos).toHaveLength(2);
  expect(resultado.lienzos.every((ancho) => ancho >= 900)).toBe(true);
  expect(resultado).toMatchObject({
    tema: 'dark',
    mismaRaiz: true,
    angular: true,
    sincrona: true,
    cerrada: true,
    desconectada: true,
    vacio: true,
    temaGlobalIntacto: true,
  });
  expect(await raizOriginal?.evaluate((el) => el === document.querySelector('[data-mf="conecta-portal-datos-login"]'))).toBe(true);
  await expect(original).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Iniciar sesión con Microsoft' })).toBeEnabled();
  await raizOriginal?.dispose();
});

for (const modo of ['espaciado', 'texto-200']) {
  test(`el contenido crece sin desbordarse con ${modo}`, async ({ page }) => {
    await servirRemoto(page);
    for (const ancho of [320, 760]) {
      await page.setViewportSize({ width: ancho, height: 844 });
      await page.goto('/ingresar');
      const raiz = page.locator('[data-mf="conecta-portal-datos-login"]');
      await expect(raiz).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      if (modo === 'espaciado') {
        await page.addStyleTag({
          content:
            '[data-mf="conecta-portal-datos-login"] *{line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important} [data-mf="conecta-portal-datos-login"] p{margin-bottom:2em!important}',
        });
      } else {
        await raiz.evaluate((elemento) => {
          const originales = [...elemento.querySelectorAll<HTMLElement>('*')].map(
            (nodo) => [nodo, getComputedStyle(nodo).fontSize] as const,
          );
          for (const [nodo, tamano] of originales) nodo.style.setProperty('font-size', `${parseFloat(tamano) * 2}px`, 'important');
        });
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await expect(page.getByRole('heading', { name: 'PORTAL DATOS', exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Iniciar sesión con Microsoft' })).toBeEnabled();
      await page.screenshot({ path: test.info().outputPath(`${ancho}.png`), fullPage: true, animations: 'disabled' });
    }
  });
}

test('movimiento reducido y colores forzados conservan el acceso legible', async ({ page, baseURL }) => {
  const kong = new URL(rutaKong, baseURL).href;
  await servirRemoto(page);
  await page.emulateMedia({ reducedMotion: 'reduce', forcedColors: 'active' });
  await page.route(kong, (ruta) => ruta.abort('aborted'));
  await page.goto('/ingresar');
  const boton = page.getByRole('button', { name: 'Iniciar sesión con Microsoft' });
  await expect(boton).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Reproducir animación' })).toBeVisible();
  expect(
    await page.locator('[data-mf="conecta-portal-datos-login"] h1').evaluate((el) => getComputedStyle(el).webkitTextFillColor),
  ).not.toBe('rgba(0, 0, 0, 0)');
  const cancelada = page.waitForEvent('requestfailed', (solicitud) => solicitud.url() === kong);
  await boton.click({ noWaitAfter: true });
  await cancelada;
  await expect(page.locator('.boton-microsoft')).toHaveAttribute('aria-busy', 'true');
  await expect(page.locator('.boton-microsoft')).toBeDisabled();
  await expect(page.locator('.spinner')).toHaveCount(0);
});
