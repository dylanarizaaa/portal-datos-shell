import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { NAVEGACION_EXTERNA } from '../autenticacion/tokens/navegacion-externa.token';
import { orquestacionLocal } from '../interceptors/orquestacion-local.interceptor';
import type { EntradaMicrofrontend } from '../microfrontends/catalogo/models/catalogo-mf.model';
import { RUTA_INICIO } from '../navegacion/constants/rutas-shell.constants';

/** El lanzador inyecta estos datos al compilar, sin leer parámetros del navegador. */
declare const MF_LOCAL: Pick<EntradaMicrofrontend, 'id' | 'etiqueta' | 'url'>;

/** La salida reinicia la sesión de prueba sin enviar el formulario a Kong. */
export const proveedoresConexion = [
  provideHttpClient(withInterceptors([orquestacionLocal(MF_LOCAL)])),
  { provide: NAVEGACION_EXTERNA, useValue: { enviarPost: () => window.location.replace(RUTA_INICIO) } },
];
