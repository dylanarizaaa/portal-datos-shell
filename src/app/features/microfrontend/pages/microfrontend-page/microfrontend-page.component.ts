import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, computed, effect, inject, untracked, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { CatalogoMfService } from '../../../../core/microfrontends/catalogo/services/catalogo-mf.service';
import { EstadoActivacionMf } from '../../../../core/microfrontends/ciclo-de-vida/enums/estado-activacion-mf.enum';
import { OrquestadorMfService } from '../../../../core/microfrontends/ciclo-de-vida/services/orquestador-mf.service';
import { observarRutaActual, tituloPortal } from '../../../../core/navegacion/utils/rutas-shell.util';
import { TemaShellService } from '../../../../core/tema/services/tema-shell.service';
import { EstadoContenidoComponent } from '../../../../shared/components/estado-contenido/estado-contenido.component';
import { EstadoContenido } from '../../../../shared/components/estado-contenido/enums/estado-contenido.enum';

/** Vincula la aplicación autorizada, la URL y el tema con la activación del MF. */
@Component({
  selector: 'app-microfrontend-page',
  imports: [EstadoContenidoComponent],
  templateUrl: './microfrontend-page.component.html',
  styleUrl: './microfrontend-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MicrofrontendPageComponent implements OnDestroy {
  readonly catalogo = inject(CatalogoMfService);
  readonly orquestador = inject(OrquestadorMfService);
  readonly estados = EstadoActivacionMf;
  readonly estadosContenido = EstadoContenido;

  private readonly router = inject(Router);
  private readonly ruta = inject(ActivatedRoute);
  private readonly tema = inject(TemaShellService);
  private readonly anfitrion = viewChild<ElementRef<HTMLElement>>('anfitrion');
  private readonly parametros = toSignal((this.ruta.parent ?? this.ruta).paramMap, {
    initialValue: (this.ruta.parent ?? this.ruta).snapshot.paramMap,
  });
  private readonly mfId = computed(() => this.parametros().get('mfId'));
  private readonly definicion = computed(() => {
    const id = this.mfId();
    return id && this.catalogo.listo() ? this.catalogo.obtenerMf(id) : undefined;
  });
  readonly anfitrionVisible = computed(() => this.catalogo.listo() && this.orquestador.estado() === EstadoActivacionMf.Activo);
  /** Identifica el destino del reintento con el nombre del catálogo vigente, sin exponer su URL. */
  readonly tituloError = computed(() => {
    const nombre = this.definicion()?.etiqueta;
    return nombre ? 'No pudimos abrir ' + nombre : 'No pudimos abrir la aplicación';
  });
  private readonly rutaActual = observarRutaActual(this.router);
  private contenedor?: HTMLElement;

  /**
   * Sincroniza la activación cuando cambia el destino, el tema o la definición autorizada. Durante una
   * actualización del catálogo conserva el montaje vigente hasta conocer la nueva disponibilidad.
   *
   * Las señales internas del orquestador quedan fuera del efecto para evitar activaciones recursivas.
   */
  constructor() {
    const titulo = inject(Title);
    effect(() => {
      const mf = this.definicion();
      titulo.setTitle(tituloPortal(mf?.activo ? mf.etiqueta : 'Aplicación no disponible'));
    });

    effect(() => {
      const contenedor = this.anfitrion()?.nativeElement;
      const rutaActual = this.rutaActual();
      const tema = this.tema.tema();
      const listo = this.catalogo.listo();
      const cargando = this.catalogo.cargando();
      const definicion = this.definicion();
      if (!contenedor) return;
      this.contenedor = contenedor;
      if (listo && cargando) return;
      untracked(() => {
        void this.orquestador.sincronizar(definicion, rutaActual, contenedor, tema).catch(() => undefined);
      });
    });
  }

  /**
   * Vuelve a consultar el menú si falló la carga. Si está disponible, reintenta el montaje conservando
   * la URL solicitada.
   */
  reintentar(): void {
    if (!this.catalogo.listo()) {
      void this.catalogo.refrescar();
      return;
    }
    if (this.catalogo.cargando()) return;
    const contenedor = this.anfitrion()?.nativeElement;
    if (contenedor && this.mfId()) {
      void this.orquestador.sincronizar(this.definicion(), this.router.url, contenedor, this.tema.tema()).catch(() => undefined);
    }
  }

  /** Regresa a la raíz del portal. La destrucción de la vista se encarga del desmontaje. */
  volverAlInicio(): void {
    void this.router.navigateByUrl('/');
  }

  /** Cierra la activación asociada a este contenedor aunque otro MF esté iniciando su montaje. */
  ngOnDestroy(): void {
    if (this.contenedor) void this.orquestador.cerrar(this.contenedor).catch(() => undefined);
  }
}
