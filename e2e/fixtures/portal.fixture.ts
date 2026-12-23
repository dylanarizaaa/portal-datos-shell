import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, type Page } from '@playwright/test';
import type { PerfilSesion } from '../../src/app/core/autenticacion/models/sesion-shell.model';
import { environment } from '../../src/environments/environment.development';

/** Operaciones del BFF que debe consultar el Shell en el perfil de desarrollo. */
export const RUTA_CATALOGO_API = `${environment.apiBaseUrl}/shell/ObtenerMenuAutorizado`;
export const RUTA_SESION_API = `${environment.apiBaseUrl}/shell/ObtenerSesionActual`;

/** Simula una sesión del BFF con un perfil opcional y sin consultar al proveedor de identidad. */
export async function prepararSesion(
  page: Page,
  datos: PerfilSesion = { id: 'usuario-prueba', nombre: null, correo: null },
): Promise<void> {
  await page.route(RUTA_SESION_API, (ruta) =>
    ruta.fulfill({
      headers: { 'access-control-allow-origin': '*' },
      json: { exitoso: true, tipo: 1, datos, mensaje: null, codigoError: null, errores: null },
    }),
  );
}

/** Reproduce el formato HTTP del catálogo autorizado con los gobiernos elegidos para el escenario. */
export function respuestaCatalogo(gobiernos: readonly unknown[]) {
  return { exitoso: true, tipo: 1, datos: { gobiernos }, mensaje: null, codigoError: null, errores: null };
}

/** Intercepta las consultas de sesión y catálogo para que el Shell proyecte el árbol recibido. */
export async function prepararCatalogo(page: Page, gobiernos: readonly unknown[]): Promise<void> {
  await prepararSesion(page);
  await page.route(RUTA_CATALOGO_API, (ruta) =>
    ruta.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: respuestaCatalogo(gobiernos) }),
  );
}

export const GOBIERNOS_PRUEBA = [
  {
    id: 'pruebas',
    tipo: 'catalogo',
    activo: true,
    etiqueta: 'Gobierno de prueba',
    descripcion: 'Escenario controlado',
    icono: 'network',
    hijos: [
      {
        id: 'planeacion',
        tipo: 'microfrontend',
        activo: true,
        etiqueta: 'Planeación de prueba',
        descripcion: 'MF controlado',
        icono: 'file',
        url: '/mf/planeacion/remoteEntry.json',
      },
      {
        id: 'deshabilitado',
        tipo: 'microfrontend',
        activo: false,
        etiqueta: 'MF deshabilitado',
        descripcion: 'No debe cargar',
        icono: 'file',
        url: '/mf/deshabilitado/remoteEntry.json',
      },
    ],
  },
] as const;

/** Sirve datos y recursos de prueba para que Native Federation cargue y monte el módulo en el navegador. */
export async function prepararPortal(page: Page): Promise<void> {
  const remoto = readFileSync(resolve('e2e/fixtures/montar.mjs'), 'utf8');
  await prepararCatalogo(page, GOBIERNOS_PRUEBA);
  await page.route('**/mf/planeacion/remoteEntry.json', (ruta) =>
    ruta.fulfill({
      json: {
        name: 'planeacion',
        exposes: [{ key: './montar', outFileName: 'montar.mjs' }],
        shared: [],
      },
    }),
  );
  await page.route('**/mf/planeacion/montar.mjs', (ruta) => ruta.fulfill({ contentType: 'text/javascript', body: remoto }));
}

/** Abre el único remoto habilitado desde el menú, como lo haría un usuario. */
export async function abrirMf(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Bienvenidos al Portal de Datos' })).toBeVisible();
  if (page.viewportSize()!.width < 768) await page.getByRole('button', { name: 'Abrir menú de aplicaciones', exact: true }).click();
  const sidebar = page.locator('app-sidebar');
  await sidebar.getByRole('button', { name: 'Gobierno de prueba', exact: true }).click();
  await sidebar.getByRole('link', { name: 'Planeación de prueba', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Aplicación de prueba' })).toBeVisible();
}
