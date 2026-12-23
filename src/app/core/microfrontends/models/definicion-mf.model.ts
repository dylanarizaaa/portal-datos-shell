/** Definición resuelta por el anfitrión, desde el catálogo o la configuración pública del Shell. */
export interface DefinicionMf {
  readonly id: string;
  readonly etiqueta: string;
  /** URL absoluta de remoteEntry.json resuelta desde la configuración. */
  readonly url: string;
  /** Prefijo absoluto de navegación dentro del portal. */
  readonly rutaBase: string;
  /** Indica la disponibilidad efectiva después de evaluar los antecesores del catálogo. */
  readonly activo: boolean;
}
