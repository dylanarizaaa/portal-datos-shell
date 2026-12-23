import { environment } from '../../../../environments/environment';

/** Sesión del BFF y salida administrada por Kong. */
export const ENDPOINTS_AUTENTICACION = {
  obtenerSesionActual: `${environment.apiBaseUrl}/shell/ObtenerSesionActual`,
  cerrarSesion: '/datos/auth/salir',
} as const;
