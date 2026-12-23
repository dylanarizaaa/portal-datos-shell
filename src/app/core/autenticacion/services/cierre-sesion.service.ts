import { inject, Injectable } from '@angular/core';
import { CatalogoMfService } from '../../microfrontends/catalogo/services/catalogo-mf.service';
import { ENDPOINTS_AUTENTICACION } from '../config/endpoints-autenticacion.config';
import { NAVEGACION_EXTERNA } from '../tokens/navegacion-externa.token';
import { SesionShellService } from './sesion-shell.service';

/** El Shell solicita a Kong el cierre mediante un POST de formulario. */
@Injectable({ providedIn: 'root' })
export class CierreSesionService {
  private readonly navegacion = inject(NAVEGACION_EXTERNA);
  private readonly catalogo = inject(CatalogoMfService);
  private readonly sesion = inject(SesionShellService);
  private ultimoEnvioMs?: number;

  /**
   * Envía la salida a Kong y limpia los datos locales. Ignora el doble clic sin bloquear
   * futuros intentos si el navegador cancela la navegación.
   */
  cerrar(): void {
    const ahora = performance.now();
    if (this.ultimoEnvioMs !== undefined && ahora - this.ultimoEnvioMs < 500) return;
    this.navegacion.enviarPost(ENDPOINTS_AUTENTICACION.cerrarSesion);
    this.ultimoEnvioMs = ahora;
    this.sesion.limpiar();
    this.catalogo.limpiar();
  }
}
