import type { OpcionContextualMenuMicrofrontend } from '@inter/mf-contrato';
import { esRutaInternaValida } from '../../navegacion/validators/ruta-interna.validator';

/** A igual profundidad, dos patrones son ambiguos si todos sus segmentos admiten un valor común. */
export function rutasCompatibles(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((parte, i) => parte === b[i] || parte.startsWith(':') || b[i]!.startsWith(':'));
}

/** Extrae únicamente segmentos internos del MF. La consulta y el fragmento nunca se trasladan a otro enlace. */
export function segmentosDelMf(rutaBase: string, rutaActual: string): string[] {
  const prefijo = rutaBase.replace(/\/$/, '') + '/';
  const camino = rutaActual.split(/[?#]/, 1)[0] ?? '';
  if (!camino.startsWith(prefijo)) return [];
  return camino.slice(prefijo.length).replace(/\/$/, '').split('/');
}

/** Impide que un valor de la URL cambie la estructura de los destinos al reutilizarlo en otra posición. */
function esParametroValido(valor: string): boolean {
  return !!valor && esRutaInternaValida(valor) && !/[/;?#%]/.test(decodeURIComponent(valor));
}

/**
 * Busca la pantalla más específica por segmentos, incluyendo sus subrutas. El validador garantiza que todos
 * los hermanos requieren exactamente los mismos parámetros. La declaración original nunca se modifica.
 *
 * @returns Destinos concretos o undefined cuando el usuario está fuera del contexto de este enlace.
 */
export function resolverOpcionesContextuales(
  opciones: readonly OpcionContextualMenuMicrofrontend[],
  camino: readonly string[],
): readonly OpcionContextualMenuMicrofrontend[] | undefined {
  let patron: string[] = [];
  for (const opcion of opciones) {
    const partes = opcion.ruta.split('/');
    if (partes.length <= patron.length || partes.length > camino.length) continue;
    if (partes.every((parte, i) => (parte.startsWith(':') ? esParametroValido(camino[i]!) : parte === camino[i]))) patron = partes;
  }
  if (!patron.length) return undefined;
  const valores = new Map<string, string>();
  patron.forEach((parte, i) => {
    if (parte.startsWith(':')) valores.set(parte, camino[i]!);
  });
  return opciones.map((opcion) => ({
    ...opcion,
    ruta: opcion.ruta
      .split('/')
      .map((parte) => valores.get(parte) ?? parte)
      .join('/'),
  }));
}
