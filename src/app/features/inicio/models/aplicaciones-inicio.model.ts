import type { EntradaCatalogo } from '../../../core/microfrontends/catalogo/models/catalogo-mf.model';

/** Datos que necesita una tarjeta. El manifiesto del MF se queda en el servicio del catálogo. */
interface AccesoInicio extends Pick<EntradaCatalogo, 'id' | 'etiqueta' | 'descripcion' | 'icono'> {
  readonly ruta: string;
}

/** La ubicación distingue aplicaciones con el mismo nombre durante la búsqueda. */
interface AplicacionInicio extends AccesoInicio {
  readonly ubicacion: string;
  readonly busqueda: string;
}

/** Los hijos conservan el orden de la API. Las aplicaciones incluyen todos los niveles de esta rama. */
export interface GrupoAplicacionesInicio extends AccesoInicio {
  readonly hijos: readonly EntradaInicio[];
  readonly aplicaciones: readonly AplicacionInicio[];
  readonly padre?: AccesoInicio;
}

export type EntradaInicio = GrupoAplicacionesInicio | AplicacionInicio;
