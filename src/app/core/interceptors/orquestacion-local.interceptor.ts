import { HttpResponse, type HttpInterceptorFn } from '@angular/common/http';
import { of } from 'rxjs';
import { ENDPOINTS_AUTENTICACION } from '../autenticacion/config/endpoints-autenticacion.config';
import type { RespuestaSesion } from '../autenticacion/models/sesion-shell.model';
import { ENDPOINTS_CATALOGO } from '../microfrontends/catalogo/config/endpoints-catalogo.config';
import { TipoEntradaCatalogo } from '../microfrontends/catalogo/enums/tipo-entrada-catalogo.enum';
import type { EntradaMicrofrontend, RespuestaCatalogo } from '../microfrontends/catalogo/models/catalogo-mf.model';

/** Simula las dos lecturas del BFF y deja que el Shell valide el acceso y monte el remoto real. */
export function orquestacionLocal(mf: Pick<EntradaMicrofrontend, 'id' | 'etiqueta' | 'url'>): HttpInterceptorFn {
  const sesion: RespuestaSesion = {
    exitoso: true,
    datos: { id: 'usuario-local', nombre: 'Desarrollo local', correo: null },
  };
  const menu: RespuestaCatalogo = {
    exitoso: true,
    datos: {
      gobiernos: [
        {
          id: 'desarrollo-local',
          tipo: TipoEntradaCatalogo.Catalogo,
          activo: true,
          etiqueta: 'Desarrollo local',
          descripcion: 'Prueba la integración de tu aplicación con el portal.',
          icono: 'blocks',
          hijos: [{ ...mf, tipo: TipoEntradaCatalogo.Microfrontend, activo: true, icono: 'monitor', descripcion: mf.url }],
        },
      ],
    },
  };

  return (peticion, siguiente) => {
    if (peticion.method === 'GET') {
      if (peticion.url === ENDPOINTS_AUTENTICACION.obtenerSesionActual) return of(new HttpResponse({ body: sesion }));
      if (peticion.url === ENDPOINTS_CATALOGO.obtenerMenuAutorizado) return of(new HttpResponse({ body: menu }));
    }
    return siguiente(peticion);
  };
}
