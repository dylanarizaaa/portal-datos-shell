import type { DefinicionMf } from '../../../core/microfrontends/models/definicion-mf.model';
import { RUTA_ACCESO } from '../../../core/navegacion/constants/rutas-shell.constants';
import { environment } from '../../../../environments/environment';

/** Identifica el remoto público de ingreso que se carga antes de consultar el catálogo de la sesión. */
export const MF_ACCESO: DefinicionMf = {
  id: 'conecta-portal-datos-login',
  etiqueta: 'Ingreso a DATOS',
  url: environment.urlLoginMf,
  rutaBase: RUTA_ACCESO,
  activo: true,
};
