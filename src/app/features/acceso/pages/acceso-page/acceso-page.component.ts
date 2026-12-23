import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, effect, inject, untracked, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { EstadoActivacionMf } from '../../../../core/microfrontends/ciclo-de-vida/enums/estado-activacion-mf.enum';
import { OrquestadorMfService } from '../../../../core/microfrontends/ciclo-de-vida/services/orquestador-mf.service';
import { observarRutaActual } from '../../../../core/navegacion/utils/rutas-shell.util';
import { TemaShellService } from '../../../../core/tema/services/tema-shell.service';
import { EstadoContenidoComponent } from '../../../../shared/components/estado-contenido/estado-contenido.component';
import { EstadoContenido } from '../../../../shared/components/estado-contenido/enums/estado-contenido.enum';
import { MF_ACCESO } from '../../constants/mf-acceso.constants';

/** Aloja el MF de ingreso fuera del layout privado. El remoto presenta la acción de inicio de sesión. */
@Component({
  selector: 'app-acceso-page',
  imports: [EstadoContenidoComponent],
  templateUrl: './acceso-page.component.html',
  styleUrl: './acceso-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccesoPageComponent implements OnDestroy {
  readonly orquestador = inject(OrquestadorMfService);
  readonly estados = EstadoActivacionMf;
  readonly estadoError = EstadoContenido.Error;

  private readonly router = inject(Router);
  private readonly tema = inject(TemaShellService);
  private readonly anfitrion = viewChild<ElementRef<HTMLElement>>('anfitrion');
  private readonly rutaActual = observarRutaActual(this.router);
  private contenedor?: HTMLElement;

  /**
   * Sincroniza la ruta y el tema del ingreso cuando el contenedor está disponible. Aísla las lecturas internas del
   * orquestador para evitar nuevas activaciones.
   */
  constructor() {
    effect(() => {
      const contenedor = this.anfitrion()?.nativeElement;
      const ruta = this.rutaActual();
      const tema = this.tema.tema();
      if (!contenedor) return;
      this.contenedor = contenedor;
      untracked(() => {
        void this.orquestador.sincronizar(MF_ACCESO, ruta, contenedor, tema);
      });
    });
  }

  /** Repite el montaje del ingreso en su contenedor actual si está disponible. */
  reintentar(): void {
    const contenedor = this.anfitrion()?.nativeElement;
    if (contenedor) {
      void this.orquestador.sincronizar(MF_ACCESO, this.router.url, contenedor, this.tema.tema());
    }
  }

  /** Solicita el cierre del ingreso al abandonar la página sin afectar al próximo MF. */
  ngOnDestroy(): void {
    if (this.contenedor) void this.orquestador.cerrar(this.contenedor);
  }
}
