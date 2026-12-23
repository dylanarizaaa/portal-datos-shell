import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  afterRenderEffect,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map, pairwise, startWith, tap } from 'rxjs';
import { CargaShellService } from '../../core/carga/services/carga-shell.service';
import { CierreSesionService } from '../../core/autenticacion/services/cierre-sesion.service';
import { SesionShellService } from '../../core/autenticacion/services/sesion-shell.service';
import { MenuShellService } from '../../core/menu/services/menu-shell.service';
import { CatalogoMfService } from '../../core/microfrontends/catalogo/services/catalogo-mf.service';
import { ModalesShellService } from '../../core/modales/services/modales-shell.service';
import { NavegacionShellService } from '../../core/navegacion/services/navegacion-shell.service';
import { PREFIJO_MICROFRONTENDS } from '../../core/navegacion/constants/rutas-shell.constants';
import { esRutaInicio } from '../../core/navegacion/utils/rutas-shell.util';
import { NotificacionesShellService } from '../../core/notificaciones/services/notificaciones-shell.service';
import { TemaShellService } from '../../core/tema/services/tema-shell.service';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { BandejaNotificacionesComponent } from '../../shared/components/notificaciones/components/bandeja-notificaciones/bandeja-notificaciones.component';
import { guardarPreferencia, leerPreferencia, PreferenciaPortal } from '../../shared/utils/preferencias-portal.util';
import { BarraSuperiorComponent } from '../components/barra-superior/barra-superior.component';
import { SidebarComponent } from '../components/sidebar/sidebar.component';

/** Composición persistente del portal. Conecta servicios globales con sus componentes visuales. */
@Component({
  selector: 'app-shell-layout',
  imports: [RouterOutlet, SidebarComponent, BarraSuperiorComponent, ModalComponent, BandejaNotificacionesComponent],
  templateUrl: './shell-layout.component.html',
  styleUrl: './shell-layout.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(window:keydown.escape)': 'cerrarMenuConEscape()',
    '(window:resize)': 'cerrarMenuAlCambiarVentana()',
  },
})
export class ShellLayoutComponent {
  private readonly cierreSesion = inject(CierreSesionService);
  readonly errorCierreSesion = signal<string | null>(null);
  private readonly catalogo = inject(CatalogoMfService);
  private readonly menu = inject(MenuShellService);
  readonly modales = inject(ModalesShellService);
  readonly carga = inject(CargaShellService);
  readonly tema = inject(TemaShellService);
  readonly notificaciones = inject(NotificacionesShellService);
  readonly perfil = inject(SesionShellService).perfil;
  readonly sidebarColapsado = signal(leerPreferencia(PreferenciaPortal.SidebarColapsado) === 'true');
  readonly menuMovilAbierto = signal(false);
  /** Los diálogos, la carga global y el menú móvil tienen prioridad sobre la bandeja. */
  readonly mostrarBandeja = computed(
    () => this.notificaciones.abierta() && !this.modales.activo() && !this.carga.activa() && !this.menuMovilAbierto(),
  );
  readonly modalesVisibles = computed(() => {
    const activo = this.modales.activo();
    return activo ? [activo] : [];
  });

  private readonly router = inject(Router);
  private readonly documento = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly navegacion = inject(NavegacionShellService);
  private readonly barraSuperior = viewChild(BarraSuperiorComponent);
  private readonly contenidoPrincipal = viewChild<ElementRef<HTMLElement>>('contenidoPrincipal');
  private recuperarFocoContenido = false;
  /** Al terminar la navegación, cierra los paneles y actualiza el catálogo al regresar de una aplicación a Inicio. */
  readonly rutaActual = toSignal(
    this.router.events.pipe(
      filter((evento) => evento instanceof NavigationEnd),
      map((evento) => evento.urlAfterRedirects),
      startWith(this.router.url),
      pairwise(),
      tap(([anterior, actual]) => {
        this.recuperarFocoContenido = true;
        this.cerrarSuperficiesNavegacion();
        if (esRutaInicio(actual) && anterior.startsWith(`${PREFIJO_MICROFRONTENDS}/`)) {
          void this.catalogo.refrescar();
        }
      }),
      map(([, actual]) => actual),
    ),
    { initialValue: this.router.url },
  );
  readonly opcionesMenu = computed(() => this.menu.menu(this.rutaActual()));

  /**
   * Inicia la consulta del catálogo si el guard aún no la resolvió. Tras una navegación, enfoca el contenido solo
   * si el control anterior desapareció y ningún diálogo o MF ha recibido el foco.
   */
  constructor() {
    void this.catalogo.cargar();
    afterRenderEffect(() => {
      this.rutaActual();
      if (this.carga.activa() || this.modales.activo() || this.menuMovilAbierto()) {
        this.recuperarFocoContenido = true;
        return;
      }
      if (!this.recuperarFocoContenido) return;
      this.recuperarFocoContenido = false;
      if (this.documento.activeElement === this.documento.body) this.contenidoPrincipal()?.nativeElement.focus({ preventScroll: true });
    });
  }

  /** Alterna el ancho en escritorio o cierra la navegación móvil que está abierta. */
  alternarSidebar(): void {
    if (this.menuMovilAbierto()) return this.cerrarMenuMovil();
    this.sidebarColapsado.update((colapsado) => !colapsado);
    guardarPreferencia(PreferenciaPortal.SidebarColapsado, String(this.sidebarColapsado()));
  }

  /** Abre la navegación de pantallas pequeñas y asegura que se presenten sus etiquetas. */
  alternarMenuMovil(): void {
    if (this.menuMovilAbierto()) this.cerrarMenuMovil();
    else {
      this.notificaciones.cerrar();
      this.menuMovilAbierto.set(true);
    }
  }

  /** Los desplegables no sobreviven a una navegación, ni siquiera al elegir la misma URL. */
  cerrarSuperficiesNavegacion(): void {
    this.notificaciones.cerrar();
    this.barraSuperior()?.cerrarPerfil();
    this.cerrarMenuMovil();
  }

  /** Cierra la navegación superpuesta y devuelve el foco al control que la abrió. */
  cerrarMenuMovil(): void {
    if (!this.menuMovilAbierto()) return;
    this.menuMovilAbierto.set(false);
    afterNextRender(
      () => {
        if (!this.menuMovilAbierto() && !this.modales.activo() && !this.carga.activa()) this.barraSuperior()?.enfocarControlMenu();
      },
      { injector: this.injector },
    );
  }

  /** Cierra el menú móvil con Escape cuando ningún diálogo o indicador de carga tiene prioridad. */
  cerrarMenuConEscape(): void {
    if (this.modales.activo() || this.carga.activa()) return;
    this.cerrarMenuMovil();
  }

  /** Descarta el estado superpuesto al cambiar de tamaño para mantener interactiva la vista de escritorio. */
  cerrarMenuAlCambiarVentana(): void {
    this.menuMovilAbierto.set(false);
  }

  /** Alterna la bandeja de eventos recibidos mediante el contrato. */
  alternarNotificaciones(): void {
    if (this.notificaciones.abierta()) this.notificaciones.cerrar();
    else this.notificaciones.abrir();
  }

  /**
   * Solicita la salida a Kong. Si falla el envío del formulario, conserva el perfil abierto para que el usuario
   * pueda reintentar.
   */
  cerrarSesion(): void {
    this.notificaciones.cerrar();
    this.errorCierreSesion.set(null);
    try {
      this.cierreSesion.cerrar();
      this.barraSuperior()?.cerrarPerfil();
    } catch {
      this.errorCierreSesion.set('Intenta nuevamente para cerrar tu sesión.');
    }
  }

  /**
   * Marca el evento como leído y, si incluye un destino, solicita navegar dentro del MF de origen. Devuelve el
   * foco a la campana cuando la URL permanece igual.
   */
  seleccionarNotificacion(clave: string): void {
    const registro = this.notificaciones.marcarLeida(clave);
    if (!registro) return;
    this.notificaciones.cerrar();
    if (registro.notificacion.rutaInterna !== undefined) {
      const rutaOrigen = this.router.url;
      void this.navegacion.navegarAMf(registro.mfId, registro.notificacion.rutaInterna).then(
        () => {
          if (this.router.url === rutaOrigen) this.recuperarFocoCampana();
        },
        () => this.recuperarFocoCampana(),
      );
    } else this.recuperarFocoCampana();
  }

  /** Leer sin cambiar de página devuelve el foco al disparador sin interrumpir otra interacción. */
  private recuperarFocoCampana(): void {
    const actual = this.documento.activeElement;
    if (
      !this.carga.activa() &&
      !this.modales.activo() &&
      !this.menuMovilAbierto() &&
      (actual === this.documento.body || actual?.closest('#panel-notificaciones'))
    )
      this.documento.getElementById('campana-notificaciones')?.focus();
  }
}
