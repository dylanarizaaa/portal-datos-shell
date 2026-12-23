import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, inject, input, output } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { ICONOS_SHELL } from '../../../../constants/iconos.constants';
import { EstadoContenidoComponent } from '../../../estado-contenido/estado-contenido.component';
import { EstadoContenido } from '../../../estado-contenido/enums/estado-contenido.enum';
import type { NotificacionVista } from '../../models/notificacion-vista.model';
import { ItemNotificacionComponent } from '../item-notificacion/item-notificacion.component';

/** Muestra los eventos recibidos y delega en el anfitrión la selección, el cierre y el reintento. */
@Component({
  selector: 'app-bandeja-notificaciones',
  imports: [EstadoContenidoComponent, ItemNotificacionComponent, LucideDynamicIcon],
  templateUrl: './bandeja-notificaciones.component.html',
  styleUrl: './bandeja-notificaciones.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:pointerdown)': 'cerrarAlPulsarFuera($event)',
    '(document:keydown.escape)': 'cerrarConEscape($event)',
  },
})
export class BandejaNotificacionesComponent {
  readonly abierta = input(false);
  readonly sinLeer = input(0);
  readonly notificaciones = input<readonly NotificacionVista[]>([]);
  readonly error = input<string>();
  readonly cerrarSolicitado = output<void>();
  readonly seleccionarNotificacion = output<string>();
  readonly reintentarSolicitado = output<void>();

  protected readonly estados = EstadoContenido;
  protected readonly iconos = ICONOS_SHELL;
  private readonly documento = inject(DOCUMENT);
  private readonly elemento = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Conserva el foco del destino y deja que la propia campana gestione los clics sobre ella. */
  cerrarAlPulsarFuera(evento: Event): void {
    const destino = evento.target;
    if (!this.abierta() || !(destino instanceof Node) || this.elemento.nativeElement.contains(destino)) return;
    const control = destino instanceof Element ? destino : destino.parentElement;
    if (control?.closest('#campana-notificaciones')) return;
    this.cerrarSolicitado.emit();
  }

  /** Escape cierra el desplegable abierto y vuelve al control que lo representa. */
  cerrarConEscape(evento: Event): void {
    if (!this.abierta()) return;
    evento.preventDefault();
    evento.stopPropagation();
    this.cerrarSolicitado.emit();
    this.documento.getElementById('campana-notificaciones')?.focus();
  }
}
