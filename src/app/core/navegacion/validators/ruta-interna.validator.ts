/**
 * Acepta destinos relativos al MF. Revisa el camino tras cada decodificación para detectar segmentos de escape,
 * rutas absolutas y salidas auxiliares.
 *
 * @returns `false` si la codificación es inválida o no se estabiliza en seis pasos.
 */
export function esRutaInternaValida(valor: unknown): valor is string {
  // eslint-disable-next-line no-control-regex -- Se rechazan deliberadamente los caracteres de control de una URL.
  if (typeof valor !== 'string' || /[\u0000-\u0020\u007f\\]/.test(valor)) return false;
  let camino = valor.split(/[?#]/, 1)[0] ?? '';
  try {
    for (let paso = 0; paso < 6; paso++) {
      if (
        // eslint-disable-next-line no-control-regex -- También se comprueban controles ocultos por codificación porcentual.
        /^\/|[:()\\\u0000-\u0020\u007f]/.test(camino) ||
        camino.split('/').some((segmento) => segmento === '.' || segmento === '..')
      )
        return false;
      const decodificado = decodeURIComponent(camino);
      if (decodificado === camino) return true;
      camino = decodificado;
    }
  } catch {
    return false;
  }
  return false;
}

/**
 * Resuelve un destino relativo y vuelve a comprobar el prefijo después de normalizar la URL.
 *
 * @param rutaBase Ruta asignada al MF por el Shell.
 * @param rutaInterna Una cadena vacía abre la raíz del MF. También se admite una consulta o un fragmento sin
 * camino.
 * @returns Ruta del portal con consulta y fragmento, o `null` si el destino no es válido.
 */
export function resolverRutaInterna(rutaBase: string, rutaInterna: unknown): string | null {
  if (!esRutaInternaValida(rutaInterna)) return null;
  const base = rutaBase.replace(/\/$/, '');
  const destino = new URL(base + (rutaInterna && !/^[?#]/.test(rutaInterna) ? '/' : '') + rutaInterna, 'https://shell.example');
  if (destino.pathname !== base && !destino.pathname.startsWith(base + '/')) return null;
  return destino.pathname + destino.search + destino.hash;
}
