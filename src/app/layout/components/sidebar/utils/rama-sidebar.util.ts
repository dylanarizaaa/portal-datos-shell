import type { MenuCompuesto, OpcionMenuCompuesto } from '../../../../core/menu/models/menu-compuesto.model';

/** Un MF de una sola pantalla permanece en el catálogo. Los enlaces contextuales se despliegan en su lista. */
export function esRama({ mfId, ruta, hijos }: OpcionMenuCompuesto): boolean {
  if (!hijos?.length) return false;
  if (!mfId) return !ruta;
  const [primera] = hijos;
  return hijos.length > 1 || primera?.ruta !== ruta || !!primera?.hijos?.length;
}

/** Busca la clave en profundidad y devuelve sus antecesores y la opción encontrada, o una lista vacía. */
export function buscarRama(menu: MenuCompuesto, clave: string): MenuCompuesto {
  for (const opcion of menu) {
    if (opcion.clave === clave) return [opcion];
    const descendientes = buscarRama(opcion.hijos ?? [], clave);
    if (descendientes.length) return [opcion, ...descendientes];
  }
  return [];
}

/** El MF es el último nivel del catálogo. Sus grupos se expanden dentro de ese nivel. */
export function resolverRamaAbierta(menu: MenuCompuesto, claves: readonly string[]): MenuCompuesto {
  const rama: OpcionMenuCompuesto[] = [];
  let opciones = menu;
  for (const clave of claves) {
    const opcion = opciones.find((entrada) => entrada.clave === clave);
    if (!opcion || !esRama(opcion)) break;
    rama.push(opcion);
    if (opcion.mfId) break;
    opciones = opcion.hijos ?? [];
  }
  return rama;
}

/**
 * Determina la selección del menú a partir de la URL, sin expandir la rama.
 *
 * @returns El recorrido con la coincidencia más específica. Las agrupaciones requieren una ruta exacta y las
 * aplicaciones admiten subrutas delimitadas por segmentos.
 */
export function ramaDesdeRuta(menu: MenuCompuesto, ruta: string): MenuCompuesto {
  /** Excluye la consulta, el fragmento y la barra final al comparar destinos. */
  const normalizar = (valor: string): string => (valor.split(/[?#]/, 1)[0] ?? '/').replace(/\/$/, '') || '/';
  const actual = normalizar(ruta);
  let seleccion: MenuCompuesto = [];
  let longitud = -1;
  /** Prioriza el destino más largo y permite que una página interna sustituya al acceso del MF con la misma ruta. */
  const visitar = (opciones: MenuCompuesto, padres: MenuCompuesto): void => {
    for (const opcion of opciones) {
      const rama = [...padres, opcion];
      const candidata = opcion.ruta ?? opcion.rutaCatalogo;
      if (candidata) {
        const destino = normalizar(candidata);
        if ((actual === destino || (!!opcion.ruta && destino !== '/' && actual.startsWith(`${destino}/`))) && destino.length >= longitud) {
          seleccion = rama;
          longitud = destino.length;
        }
      }
      // Si el único enlace repite el acceso al MF, la selección corresponde al acceso del catálogo.
      if (opcion.hijos && (!opcion.mfId || esRama(opcion))) visitar(opcion.hijos, rama);
    }
  };
  visitar(menu, []);
  return seleccion;
}
