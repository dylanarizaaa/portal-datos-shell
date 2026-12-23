import { inject, Injectable, signal } from '@angular/core';
import type { MenuMicrofrontend, OpcionMenuMicrofrontend } from '@inter/mf-contrato';
import { CatalogoMfService } from '../../microfrontends/catalogo/services/catalogo-mf.service';
import { TipoEntradaCatalogo } from '../../microfrontends/catalogo/enums/tipo-entrada-catalogo.enum';
import type { EntradaCatalogo } from '../../microfrontends/catalogo/models/catalogo-mf.model';
import { rutaCatalogo, rutaMicrofrontend } from '../../navegacion/utils/rutas-shell.util';
import { resolverRutaInterna } from '../../navegacion/validators/ruta-interna.validator';
import type { MenuCompuesto, OpcionMenuCompuesto } from '../models/menu-compuesto.model';
import type { ContribucionMenuMf } from '../models/contribucion-menu-mf.model';
import { resolverOpcionesContextuales, segmentosDelMf } from '../utils/contexto-menu.util';

/** Combina el catálogo autorizado con las opciones de la única activación vigente. */
@Injectable({ providedIn: 'root' })
export class MenuShellService {
  private readonly catalogo = inject(CatalogoMfService);
  private readonly contribucion = signal<ContribucionMenuMf | null>(null);

  /** Proyecta el menú a partir de la navegación confirmada, incluso tras recargar o volver con el historial. */
  menu(rutaActual = ''): MenuCompuesto {
    const aporte = this.contribucion();
    const camino = aporte ? segmentosDelMf(aporte.rutaBase, rutaActual) : [];
    return this.convertirCatalogo(this.catalogo.arbol(), aporte, camino);
  }

  /** Asocia el menú validado con el montaje que lo publicó para poder retirarlo al desmontar. */
  establecer(propietarioId: string, mfId: string, rutaBase: string, opciones: MenuMicrofrontend): void {
    this.contribucion.set({ propietarioId, mfId, rutaBase, opciones });
  }

  /**
   * Retira el menú solo si aún pertenece a la activación indicada. Un desmontaje tardío conserva el menú de su
   * sucesora.
   */
  retirar(propietarioId: string): void {
    if (this.contribucion()?.propietarioId === propietarioId) this.contribucion.set(null);
  }

  /** Construye las rutas del catálogo y añade opciones remotas únicamente al MF cuyo montaje se aceptó. */
  private convertirCatalogo(
    nodos: readonly EntradaCatalogo[],
    aportacion: ContribucionMenuMf | null,
    camino: readonly string[],
  ): MenuCompuesto {
    return nodos.map((nodo): OpcionMenuCompuesto => {
      const comun = { clave: 'shell:' + nodo.id, etiqueta: nodo.etiqueta, icono: nodo.icono };
      if (nodo.tipo === TipoEntradaCatalogo.Catalogo)
        return {
          ...comun,
          rutaCatalogo: rutaCatalogo(nodo.id),
          hijos: this.convertirCatalogo(nodo.hijos, aportacion, camino),
        };
      return {
        ...comun,
        mfId: nodo.id,
        ruta: rutaMicrofrontend(nodo.id),
        hijos:
          aportacion?.mfId === nodo.id
            ? this.convertirRemoto(aportacion.opciones, aportacion.rutaBase, aportacion.propietarioId, camino)
            : undefined,
      };
    });
  }

  /**
   * Resuelve los destinos relativos del MF y distingue las claves de cada montaje para evitar reutilizar opciones
   * anteriores.
   */
  private convertirRemoto(
    opciones: readonly OpcionMenuMicrofrontend[],
    rutaBase: string,
    propietario: string,
    camino: readonly string[],
  ): MenuCompuesto {
    return opciones.map((opcion): OpcionMenuCompuesto => {
      if (typeof opcion.ruta === 'string') {
        const ruta = resolverRutaInterna(rutaBase, opcion.ruta);
        const contexto = opcion.opciones && resolverOpcionesContextuales(opcion.opciones, camino);
        return {
          clave: 'mf:' + propietario + ':ruta:' + opcion.ruta,
          etiqueta: opcion.etiqueta,
          icono: opcion.icono,
          ruta: ruta ?? undefined,
          hijos: contexto && this.convertirRemoto(contexto, rutaBase, propietario, camino),
        };
      }
      return {
        clave: 'mf:' + propietario + ':grupo:' + opcion.id,
        etiqueta: opcion.etiqueta,
        icono: opcion.icono,
        hijos: this.convertirRemoto(opcion.opciones, rutaBase, propietario, camino),
      };
    });
  }
}
