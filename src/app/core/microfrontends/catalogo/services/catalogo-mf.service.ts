import { DOCUMENT } from '@angular/common';
import { HttpClient, HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, firstValueFrom, of, Subject, takeUntil } from 'rxjs';
import { EstadoSesion } from '../../../autenticacion/enums/estado-sesion.enum';
import { SesionShellService } from '../../../autenticacion/services/sesion-shell.service';
import { CargaShellService } from '../../../carga/services/carga-shell.service';
import { RUTA_ACCESO } from '../../../navegacion/constants/rutas-shell.constants';
import { rutaMicrofrontend } from '../../../navegacion/utils/rutas-shell.util';
import type { DefinicionMf } from '../../models/definicion-mf.model';
import { ENDPOINTS_CATALOGO } from '../config/endpoints-catalogo.config';
import { TipoEntradaCatalogo } from '../enums/tipo-entrada-catalogo.enum';
import type { CatalogoMf, EntradaCatalogo, RespuestaCatalogo } from '../models/catalogo-mf.model';

/** Mantiene el catálogo autorizado de la sesión y deriva de él tanto la navegación como el acceso directo. */
@Injectable({ providedIn: 'root' })
export class CatalogoMfService {
  private readonly http = inject(HttpClient);
  private readonly documento = inject(DOCUMENT);
  private readonly carga = inject(CargaShellService);
  private readonly sesion = inject(SesionShellService);
  private readonly router = inject(Router);
  private readonly origen = signal<readonly CatalogoMf[] | null>(null);
  private readonly cargandoInterno = signal(false);
  private readonly errorInterno = signal(false);
  private readonly cancelarPeticion = new Subject<void>();
  private pendiente: Promise<void> | undefined;

  readonly cargando = this.cargandoInterno.asReadonly();
  readonly error = this.errorInterno.asReadonly();
  /** Un menú vacío es válido. Solo null indica que no hay una respuesta disponible. */
  readonly listo = computed(() => this.origen() !== null);
  /** El árbol y el índice de acceso directo comparten la misma disponibilidad heredada. */
  private readonly proyeccion = computed(() => {
    const definiciones = new Map<string, DefinicionMf>();
    /**
     * Indexa también los MF inactivos para distinguirlos de los desconocidos. Omite del árbol visible las ramas que
     * quedan sin aplicaciones habilitadas.
     */
    const proyectarCatalogo = (catalogo: CatalogoMf, padreActivo: boolean): CatalogoMf | null => {
      const activo = padreActivo && catalogo.activo;
      const hijos: EntradaCatalogo[] = [];
      for (const nodo of catalogo.hijos) {
        if (nodo.tipo === TipoEntradaCatalogo.Catalogo) {
          const visible = proyectarCatalogo(nodo, activo);
          if (visible) hijos.push(visible);
          continue;
        }
        const disponible = activo && nodo.activo;
        definiciones.set(nodo.id, {
          id: nodo.id,
          etiqueta: nodo.etiqueta,
          activo: disponible,
          url: new URL(nodo.url, this.documento.baseURI).href,
          rutaBase: rutaMicrofrontend(nodo.id),
        });
        if (disponible) hijos.push(nodo);
      }
      return hijos.length ? { ...catalogo, hijos } : null;
    };
    const arbol = (this.origen() ?? []).map((catalogo) => proyectarCatalogo(catalogo, true)).filter((catalogo) => catalogo !== null);
    return { arbol, definiciones };
  });

  /** Los grupos sin aplicaciones disponibles se omiten de la navegación. */
  readonly arbol = computed<readonly CatalogoMf[]>(() => this.proyeccion().arbol);

  /**
   * Reutiliza la petición pendiente o el catálogo ya cargado, incluso cuando el usuario carece de aplicaciones
   * asignadas. Un error espera el reintento explícito del usuario.
   */
  cargar(): Promise<void> {
    if (this.pendiente) return this.pendiente;
    if (this.listo() || this.error()) return Promise.resolve();
    return this.refrescar();
  }

  /**
   * Consulta de nuevo el catálogo y comparte la petición entre llamadas simultáneas. Descarta respuestas de
   * consultas invalidadas.
   *
   * Un 401 limpia la sesión y vuelve al ingreso. Los demás fallos activan el estado de reintento. Una lista vacía
   * es una respuesta válida.
   */
  refrescar(): Promise<void> {
    if (this.pendiente) return this.pendiente;
    this.cargandoInterno.set(true);
    this.errorInterno.set(false);
    const carga = this.carga.ejecutar('catalogo-shell', async () => {
      const respuesta = await firstValueFrom(
        this.http.get<RespuestaCatalogo>(ENDPOINTS_CATALOGO.obtenerMenuAutorizado).pipe(
          takeUntil(this.cancelarPeticion),
          catchError((error: HttpErrorResponse) =>
            of<HttpStatusCode.Unauthorized | null>(error.status === HttpStatusCode.Unauthorized ? HttpStatusCode.Unauthorized : null),
          ),
        ),
        { defaultValue: null },
      );
      if (this.pendiente !== carga) return;
      if (respuesta === HttpStatusCode.Unauthorized) {
        this.limpiar();
        this.sesion.limpiar();
        void this.router.navigateByUrl(RUTA_ACCESO, { replaceUrl: true, info: EstadoSesion.SinSesion });
        return;
      }
      const gobiernos = respuesta?.exitoso ? (respuesta.datos?.gobiernos ?? null) : null;
      this.origen.set(gobiernos);
      this.errorInterno.set(gobiernos === null);
      this.cargandoInterno.set(false);
      this.pendiente = undefined;
    });
    this.pendiente = carga;
    return carga;
  }

  /** Invalida la petición en curso y descarta el árbol y los estados de la sesión anterior. */
  limpiar(): void {
    this.pendiente = undefined;
    this.cancelarPeticion.next();
    this.origen.set(null);
    this.cargandoInterno.set(false);
    this.errorInterno.set(false);
  }

  /**
   * Busca una aplicación en el índice del catálogo actual.
   *
   * @returns La definición con su disponibilidad heredada, o `undefined` si el ID no figura en el catálogo.
   */
  obtenerMf(id: string): DefinicionMf | undefined {
    return this.proyeccion().definiciones.get(id);
  }
}
