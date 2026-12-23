import { environment } from '../../../../../environments/environment';

/** Consulta del árbol autorizado para la sesión actual en el BFF del Shell. */
export const ENDPOINTS_CATALOGO = {
  obtenerMenuAutorizado: `${environment.apiBaseUrl}/shell/ObtenerMenuAutorizado`,
} as const;
