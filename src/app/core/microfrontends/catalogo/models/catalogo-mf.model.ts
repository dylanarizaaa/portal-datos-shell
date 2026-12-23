import { TipoEntradaCatalogo } from '../enums/tipo-entrada-catalogo.enum';

/** Datos comunes de un nodo. Su disponibilidad depende de su marca `activo` y de la de todos sus antecesores. */
interface NodoCatalogoBase {
  readonly id: string;
  readonly etiqueta: string;
  readonly descripcion: string;
  readonly icono: string;
  readonly activo: boolean;
}
/** Agrupación recursiva del catálogo autorizado por la API. */
export interface CatalogoMf extends NodoCatalogoBase {
  readonly tipo: TipoEntradaCatalogo.Catalogo;
  readonly hijos: readonly EntradaCatalogo[];
}
/** Define una aplicación y la URL de su manifiesto de federación. La ruta de navegación se calcula a partir del ID. */
export interface EntradaMicrofrontend extends NodoCatalogoBase {
  readonly tipo: TipoEntradaCatalogo.Microfrontend;
  readonly url: string;
}
/** Hijo de un gobierno o frente, discriminado por el campo `tipo`. */
export type EntradaCatalogo = CatalogoMf | EntradaMicrofrontend;
/** Gobiernos y aplicaciones que el BFF devuelve para la sesión actual. */
export interface RespuestaCatalogo {
  readonly exitoso: boolean;
  readonly datos: { readonly gobiernos: readonly CatalogoMf[] } | null;
}
