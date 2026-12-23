import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { EstadoNavegacion, type ResultadoNavegacion } from '@inter/mf-contrato';
import { CatalogoMfService } from '../../microfrontends/catalogo/services/catalogo-mf.service';
import { resolverRutaInterna } from '../validators/ruta-interna.validator';

/** Integra el router del portal con la política y los resultados del contrato. */
@Injectable({ providedIn: 'root' })
export class NavegacionShellService {
  private readonly router = inject(Router);
  private readonly catalogo = inject(CatalogoMfService);

  /**
   * Resuelve el destino con el catálogo de la sesión antes de delegar la navegación.
   *
   * @returns `Fallida` si falta el catálogo, `Invalida` si el ID es desconocido o `Cancelada` si la aplicación
   * está deshabilitada.
   */
  async navegarAMf(mfId: string, rutaInterna: string): Promise<ResultadoNavegacion> {
    if (!this.catalogo.listo()) return { estado: EstadoNavegacion.Fallida };
    const mf = this.catalogo.obtenerMf(mfId);
    if (!mf) return { estado: EstadoNavegacion.Invalida };
    if (!mf.activo) return { estado: EstadoNavegacion.Cancelada };
    return this.navegarDentro(mf.rutaBase, rutaInterna);
  }

  /**
   * Navega dentro del prefijo del MF y conserva la consulta y el fragmento.
   *
   * @param rutaBase Prefijo absoluto del MF dentro del portal.
   * @param rutaInterna Destino relativo solicitado por la aplicación.
   * @returns El resultado del contrato con la URL efectiva si se completó la navegación o si la ruta ya estaba
   * activa.
   */
  async navegarDentro(rutaBase: string, rutaInterna: string): Promise<ResultadoNavegacion> {
    const destino = resolverRutaInterna(rutaBase, rutaInterna);
    if (destino === null) return { estado: EstadoNavegacion.Invalida };
    try {
      const normalizado = this.router.serializeUrl(this.router.parseUrl(destino));
      if (this.router.url === normalizado) return { estado: EstadoNavegacion.SinCambios, rutaFinal: this.router.url };
      const completada = await this.router.navigateByUrl(normalizado);
      return completada ? { estado: EstadoNavegacion.Completada, rutaFinal: this.router.url } : { estado: EstadoNavegacion.Cancelada };
    } catch {
      return { estado: EstadoNavegacion.Fallida };
    }
  }
}
