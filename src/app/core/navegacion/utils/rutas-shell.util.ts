import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, type Router } from '@angular/router';
import { filter, map } from 'rxjs';
import { PREFIJO_CATALOGO, PREFIJO_MICROFRONTENDS, RUTA_INICIO } from '../constants/rutas-shell.constants';

/** Conserva el nombre de la pantalla al inicio de la pestaña, incluso cuando el navegador recorta el título. */
export function tituloPortal(nombre: string): string {
  return `${nombre} · DATOS`;
}

/** Genera la ruta de un gobierno o frente y codifica su ID como un único segmento. */
export function rutaCatalogo(id: string): string {
  return `${PREFIJO_CATALOGO}/${encodeURIComponent(id)}`;
}

/** Construye la ruta base de la aplicación sin incorporar sus rutas internas. */
export function rutaMicrofrontend(id: string): string {
  return `${PREFIJO_MICROFRONTENDS}/${encodeURIComponent(id)}`;
}

/** Reconoce la raíz y el retorno del ingreso aunque la URL incluya parámetros o un fragmento. */
export function esRutaInicio(url: string): boolean {
  const ruta = url.split(/[?#]/, 1)[0];
  return ruta === '/' || ruta === RUTA_INICIO;
}

/** Distingue el listado de aplicaciones y su ruta anterior de las pantallas de un MF. */
export function esListadoAplicaciones(url: string): boolean {
  const ruta = url.split(/[?#]/, 1)[0]?.replace(/\/$/, '');
  return ruta === PREFIJO_MICROFRONTENDS || ruta === PREFIJO_CATALOGO;
}

/** Observa la URL confirmada durante la vida del componente que aloja el microfrontend. */
export function observarRutaActual(router: Router) {
  return toSignal(
    router.events.pipe(
      filter((evento) => evento instanceof NavigationEnd),
      map(() => router.url),
    ),
    { initialValue: router.url },
  );
}
