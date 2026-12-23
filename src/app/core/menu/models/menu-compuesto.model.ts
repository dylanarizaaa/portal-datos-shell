/** Nodo del portal. Tanto el acceso al MF como un enlace contextual pueden tener ruta e hijos a la vez. */
export interface OpcionMenuCompuesto {
  readonly clave: string;
  readonly etiqueta: string;
  readonly icono?: string;
  /** Identifica el acceso del catálogo al MF, aunque todavía no publique opciones. */
  readonly mfId?: string;
  readonly ruta?: string;
  /** Identifica la página de la agrupación en Inicio. Explorarla en el menú lateral no cambia esa página. */
  readonly rutaCatalogo?: string;
  /** En un MF, `undefined` indica que el menú aún no se aceptó y `[]` representa un menú válido sin opciones. */
  readonly hijos?: readonly OpcionMenuCompuesto[];
}
/** Opciones de un nivel del catálogo o del menú que publicó el MF activo. */
export type MenuCompuesto = readonly OpcionMenuCompuesto[];
