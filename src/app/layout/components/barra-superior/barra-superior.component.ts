import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, input, output, signal, viewChild } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { ICONOS_SHELL } from '../../../shared/constants/iconos.constants';
import { CampanaNotificacionesComponent } from '../../../shared/components/notificaciones/components/campana-notificaciones/campana-notificaciones.component';
import type { PerfilSesion } from '../../../core/autenticacion/models/sesion-shell.model';
import { EstadoContenidoComponent } from '../../../shared/components/estado-contenido/estado-contenido.component';
import { EstadoContenido } from '../../../shared/components/estado-contenido/enums/estado-contenido.enum';

/** Coordina el perfil y la campana con la bandeja que el layout proyecta en la barra superior. */
@Component({
  selector: 'app-barra-superior',
  imports: [CampanaNotificacionesComponent, LucideDynamicIcon, EstadoContenidoComponent],
  templateUrl: './barra-superior.component.html',
  styleUrl: './barra-superior.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:click)': 'cerrarAlPulsarFuera($event)',
    '(document:keydown.escape)': 'cerrarConEscape($event)',
  },
})
export class BarraSuperiorComponent {
  readonly estados = EstadoContenido;
  readonly iconos = ICONOS_SHELL;
  /** Datos del perfil confirmado. Si faltan, la cuenta sigue permitiendo solicitar el cierre de sesión. */
  readonly perfil = input<PerfilSesion | null>(null);
  readonly errorCierreSesion = input<string | null>(null);
  readonly contador = input(0);
  readonly bandejaAbierta = input(false);
  readonly menuMovilAbierto = input(false);
  /** Un diálogo global tiene prioridad sobre el desplegable local del perfil. */
  readonly interaccionSuspendida = input(false);
  readonly abrirNotificacionesSolicitado = output<void>();
  readonly cerrarNotificacionesSolicitado = output<void>();
  readonly alternarMenuSolicitado = output<void>();
  readonly cerrarSesionSolicitado = output<void>();
  readonly perfilAbierto = signal(false);
  private readonly nombres = computed(() => this.perfil()?.nombre?.trim().split(/\s+/) ?? []);
  readonly primerNombre = computed(() => this.nombres()[0] || 'Mi cuenta');
  readonly iniciales = computed(() =>
    this.nombres()
      .slice(0, 2)
      .map((parte) => parte.charAt(0))
      .join('')
      .toLocaleUpperCase('es'),
  );

  private readonly acciones = viewChild.required<ElementRef<HTMLElement>>('acciones');
  private readonly botonPerfil = viewChild<ElementRef<HTMLButtonElement>>('botonPerfil');
  private readonly botonMenu = viewChild<ElementRef<HTMLButtonElement>>('botonMenu');

  /** Cierra el perfil si se abre la bandeja desde un MF, el menú móvil o un diálogo. */
  constructor() {
    effect(() => {
      if (this.interaccionSuspendida() || this.menuMovilAbierto() || this.bandejaAbierta()) this.perfilAbierto.set(false);
    });
  }

  /** Solicita cerrar la bandeja antes de abrir el perfil, también cuando se usa el teclado. */
  alternarPerfil(): void {
    if (!this.perfilAbierto() && this.bandejaAbierta()) this.cerrarNotificacionesSolicitado.emit();
    this.perfilAbierto.update((abierto) => !abierto);
  }

  /** Cierra por navegación sin devolver el foco a una vista que se está abandonando. */
  cerrarPerfil(): void {
    this.perfilAbierto.set(false);
  }

  /** Delega la salida en el layout y conserva abierto el perfil hasta que se acepte la solicitud. */
  cerrarSesion(): void {
    if (!this.perfilAbierto()) return;
    this.cerrarSesionSolicitado.emit();
  }

  /** Cierra el perfil antes de solicitar la bandeja global. */
  abrirNotificaciones(): void {
    if (this.interaccionSuspendida()) return;
    this.perfilAbierto.set(false);
    this.abrirNotificacionesSolicitado.emit();
  }

  /** Devuelve el foco al control que abrió la navegación móvil. */
  enfocarControlMenu(): void {
    this.botonMenu()?.nativeElement.focus();
  }

  /** Cierra el perfil al pulsar fuera de los controles sin desplazar el foco del destino. */
  cerrarAlPulsarFuera(evento: Event): void {
    if (this.perfilAbierto() && evento.target instanceof Node && !this.acciones().nativeElement.contains(evento.target)) {
      this.perfilAbierto.set(false);
    }
  }

  /** Escape cierra solo el perfil abierto y devuelve el foco al botón de origen. */
  cerrarConEscape(evento: Event): void {
    if (!this.perfilAbierto()) return;
    evento.stopPropagation();
    this.perfilAbierto.set(false);
    this.botonPerfil()?.nativeElement.focus();
  }
}
