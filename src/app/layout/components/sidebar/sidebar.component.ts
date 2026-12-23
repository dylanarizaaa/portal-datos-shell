import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Router, RouterLink, type UrlTree } from '@angular/router';
import { TemaShell } from '@inter/mf-contrato';
import { LucideDynamicIcon } from '@lucide/angular';
import type { MenuCompuesto, OpcionMenuCompuesto } from '../../../core/menu/models/menu-compuesto.model';
import { resolverIcono } from '@inter/iconos-conecta';
import { ICONOS_SHELL } from '../../../shared/constants/iconos.constants';
import { esListadoAplicaciones, esRutaInicio } from '../../../core/navegacion/utils/rutas-shell.util';
import type { PanelSidebar } from './models/panel-sidebar.model';
import { buscarRama, esRama, ramaDesdeRuta, resolverRamaAbierta } from './utils/rama-sidebar.util';

/** Recorre el catálogo por niveles y despliega los grupos del MF en la misma lista. */
@Component({
  selector: 'app-sidebar',
  imports: [NgTemplateOutlet, RouterLink, LucideDynamicIcon],
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:click)': 'cerrarAlPulsarFuera($event)',
    '(document:keydown.escape)': 'cerrarConEscape($event)',
    '(keydown.tab)': 'contenerFocoMovil($event)',
    '(window:resize)': 'cerrarPanel()',
    '(window:scroll)': 'cerrarPanel()',
  },
})
export class SidebarComponent {
  readonly iconos = ICONOS_SHELL;
  readonly icono = resolverIcono;
  /** Árbol autorizado con la contribución del MF que completó el montaje. */
  readonly opciones = input<MenuCompuesto>([]);
  /** URL del contenido central, independiente del nivel explorado en el menú. */
  readonly rutaActual = input('/');
  readonly colapsado = input(false);
  readonly movilAbierto = input(false);
  readonly interaccionSuspendida = input(false);
  readonly tema = input(TemaShell.Claro);
  readonly colapsoSolicitado = output<void>();
  readonly cerrarMovilSolicitado = output<void>();
  readonly temaSolicitado = output<void>();
  readonly navegacionSolicitada = output<void>();
  readonly oscuro = computed(() => this.tema() === TemaShell.Oscuro);
  readonly inicioActivo = computed(() => esRutaInicio(this.rutaActual()));
  readonly compacto = computed(() => this.colapsado() && !this.movilAbierto());
  readonly panel = signal<PanelSidebar | null>(null);

  private readonly camino = signal<readonly string[]>([]);
  private readonly seleccionCatalogoAnterior = signal<string | null>(null);
  private readonly cierreMovil = viewChild<ElementRef<HTMLButtonElement>>('cierreMovil');
  private readonly panelLateral = viewChild<ElementRef<HTMLElement>>('panelLateral');
  private readonly elemento = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly documento = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly posiciones = new Map<string, number>();
  private ultimaRuta = '';
  private ultimaSeleccion = '';
  private estabaEnMf = false;
  private ultimoMenuPublicado = false;
  private restaurarLista = false;
  private focoPendiente: string | null = null;

  /** Ruta en el árbol que corresponde al destino del enrutador. */
  readonly ramaActiva = computed(() => ramaDesdeRuta(this.opciones(), this.rutaActual()));
  readonly claveActiva = computed(() => this.ramaActiva().at(-1)?.clave ?? '');
  readonly mfActivo = computed(() => this.ramaActiva().find((opcion) => opcion.mfId));
  readonly menuMfAceptado = computed(() => this.mfActivo()?.hijos !== undefined);
  /** Un MF pendiente o fallido conserva la selección válida del catálogo, además del nivel. */
  readonly ramaSeleccionada = computed(() => {
    const rama = this.ramaActiva();
    const indiceMf = rama.findIndex((opcion) => opcion.mfId);
    if (indiceMf < 0 || this.menuMfAceptado()) return rama;
    const anterior = this.seleccionCatalogoAnterior();
    const conservada = anterior ? buscarRama(this.opciones(), anterior) : [];
    return conservada.length ? conservada : rama.slice(0, indiceMf);
  });
  readonly claveSeleccionada = computed(() => this.ramaSeleccionada().at(-1)?.clave ?? '');
  readonly gruposActivos = computed(
    () =>
      new Set(
        this.ramaSeleccionada()
          .filter(esRama)
          .map((opcion) => opcion.clave),
      ),
  );
  /** Una entrada directa despliega los grupos que contienen la pantalla activa. */
  readonly gruposExpandidos = linkedSignal(() => this.gruposActivos());
  /** Limita el recorrido a las ramas que siguen disponibles tras un cambio de menú. */
  readonly ramaAbierta = computed(() => resolverRamaAbierta(this.opciones(), this.camino()));
  readonly contexto = computed(() => this.ramaAbierta().at(-1));
  /** El disparador compacto refleja la selección real, no la rama explorada por sí sola. */
  readonly contextoActivo = computed(() => {
    const contexto = this.contexto();
    return contexto ? this.gruposActivos().has(contexto.clave) : this.ramaSeleccionada().length > 0;
  });
  /** La pantalla activa determina la acción aunque se esté explorando otra rama del menú. */
  readonly retorno = computed(() => {
    const destino = this.ramaAbierta().at(-2)?.etiqueta;
    return this.mfActivo()
      ? { icono: this.iconos.menu, etiqueta: destino ? `Ver menú de ${destino}` : 'Ver menú principal' }
      : { icono: this.iconos['arrow-left'], etiqueta: destino ? `Volver a ${destino}` : 'Volver al menú principal' };
  });
  /** Solo el enlace padre de la pantalla activa muestra el acordeón. El acceso al MF conserva su nivel. */
  readonly padreContextual = computed(() => {
    const padre = this.ramaActiva().at(-2);
    return padre?.ruta && !padre.mfId ? padre.clave : undefined;
  });
  /** Cambiar de registro o pantalla vuelve a mostrar la selección. Un cambio de tema respeta el cierre manual. */
  readonly contextoExpandido = linkedSignal({ source: this.claveActiva, computation: (clave) => !!clave });

  /**
   * Sincroniza la selección y el menú publicado con la navegación del portal. Una URL directa recupera los padres
   * del MF. Si el usuario ya exploraba el catálogo y el montaje falla, conserva el nivel y la selección
   * anteriores.
   *
   * Al cambiar de nivel, espera a que Angular dibuje las nuevas opciones para recuperar el desplazamiento y el
   * foco.
   */
  constructor() {
    effect(() => {
      const ruta = this.rutaActual();
      const seleccion = this.claveActiva();
      const mfActivo = !!this.mfActivo();
      const menuPublicado = this.menuMfAceptado();
      if (ruta === this.ultimaRuta && seleccion === this.ultimaSeleccion && menuPublicado === this.ultimoMenuPublicado) return;
      const enlaceInicial = !this.ultimaRuta || (ruta === this.ultimaRuta && !this.ultimaSeleccion);
      const veniaDeMf = this.estabaEnMf;
      this.ultimaRuta = ruta;
      this.ultimaSeleccion = seleccion;
      this.estabaEnMf = mfActivo;
      this.ultimoMenuPublicado = menuPublicado;
      untracked(() => {
        if (this.inicioActivo()) this.seleccionCatalogoAnterior.set(null);
        else if (!mfActivo && this.ramaActiva().at(-1)?.rutaCatalogo) this.seleccionCatalogoAnterior.set(this.claveActiva());
        else if (menuPublicado) {
          const rama = this.ramaActiva();
          const indiceMf = rama.findIndex((opcion) => opcion.mfId);
          this.seleccionCatalogoAnterior.set(rama[indiceMf - 1]?.clave ?? null);
        }
        if (menuPublicado) {
          this.cambiarRama(this.ramaActiva());
          return;
        }
        if (!mfActivo && !veniaDeMf) return;
        // Al salir o esperar el montaje se conserva el último nivel del catálogo.
        const rama = this.ramaAbierta();
        const indiceMf = rama.findIndex((opcion) => opcion.mfId);
        if (indiceMf >= 0) this.cambiarRama(rama.slice(0, indiceMf));
        else if (mfActivo) this.cambiarRama(enlaceInicial ? this.ramaActiva() : rama);
      });
    });
    effect(() => {
      this.colapsado();
      this.movilAbierto();
      this.interaccionSuspendida();
      this.rutaActual();
      this.opciones();
      untracked(() => this.cerrarPanel());
    });
    afterRenderEffect(() => {
      if (this.movilAbierto()) this.cierreMovil()?.nativeElement.focus();
    });
    afterRenderEffect(() => {
      this.ramaAbierta();
      this.colapsado();
      this.movilAbierto();
      const abierto = this.panel();
      const region = this.regionVisible();
      const lista = region?.querySelector<HTMLElement>('.opciones');
      if (lista && this.restaurarLista) {
        lista.scrollTop = this.posiciones.get(this.contexto()?.clave ?? '') ?? 0;
        this.restaurarLista = false;
      }
      if (region && this.focoPendiente) {
        const clave = this.focoPendiente;
        [...region.querySelectorAll<HTMLElement>('[data-clave]')]
          .find((nodo) => nodo.dataset['clave'] === clave)
          ?.focus({ preventScroll: true });
        this.focoPendiente = null;
      }
      const flotante = this.panelLateral()?.nativeElement;
      const ventana = this.documento.defaultView;
      if (!abierto || !flotante || !ventana) return;
      this.contextoExpandido();
      this.gruposExpandidos();
      const margen = Number.parseFloat(ventana.getComputedStyle(flotante).getPropertyValue('--margen-panel')) || 0;
      const superior = Math.max(
        margen,
        Math.min(abierto.origen.getBoundingClientRect().top, ventana.innerHeight - margen - flotante.getBoundingClientRect().height),
      );
      if (superior !== abierto.superior || abierto.enfocarContenido) this.panel.set({ ...abierto, superior, enfocarContenido: false });
      if (abierto.enfocarContenido) flotante.querySelector<HTMLElement>('a[href],button:not([disabled])')?.focus();
    });
  }

  /** Cambia solo la visibilidad de los subitems, sin navegar ni cerrar el menú móvil o el panel flotante. */
  alternarGrupo(clave: string, contextual: boolean): void {
    if (contextual) {
      this.contextoExpandido.update((expandido) => !expandido);
      return;
    }
    const claves = new Set(this.gruposExpandidos());
    if (claves.has(clave)) claves.delete(clave);
    else claves.add(clave);
    this.gruposExpandidos.set(claves);
  }

  /** Dentro del MF se conserva el nivel, el foco y la pantalla actual. */
  abrirRama(opcion: OpcionMenuCompuesto): void {
    if (this.contexto()?.mfId) {
      this.alternarGrupo(opcion.clave, false);
      return;
    }
    this.guardarPosicion();
    this.cambiarRama(buscarRama(this.opciones(), opcion.clave), opcion.hijos?.[0]?.clave ?? opcion.clave);
  }

  /** En el catálogo, el centro sigue al nivel indicado por el botón. Dentro de un MF solo cambia el menú. */
  volverNivel(): void {
    const actual = this.contexto();
    if (!actual) return;
    const superior = this.ramaAbierta().slice(0, -1);
    this.guardarPosicion();
    this.cambiarRama(superior, actual.clave);

    const catalogoActual = this.ramaActiva().at(-1)?.rutaCatalogo;
    if (!catalogoActual && !esListadoAplicaciones(this.rutaActual())) return;
    const destino = superior.at(-1)?.rutaCatalogo ?? '/';
    if (destino === catalogoActual) return;
    this.navegacionSolicitada.emit();
    void this.router.navigateByUrl(destino);
  }

  /** Recorre las filas visibles, incluidas las acciones de los grupos contextuales. */
  tecladoLista(evento: KeyboardEvent): void {
    if (!(evento.target instanceof HTMLElement) || !(evento.currentTarget instanceof HTMLElement)) return;
    if (evento.key === 'ArrowLeft' && this.contexto()) {
      evento.preventDefault();
      this.volverNivel();
    } else if (evento.key === 'ArrowRight' && evento.target.matches('button:not([aria-expanded="true"])')) {
      evento.preventDefault();
      evento.target.click();
    } else if (evento.key === 'ArrowDown' || evento.key === 'ArrowUp') {
      evento.preventDefault();
      const controles = [...evento.currentTarget.querySelectorAll<HTMLElement>(':is(a,button):not([hidden] *)')];
      const siguiente = controles.indexOf(evento.target) + (evento.key === 'ArrowUp' ? -1 : 1);
      controles[siguiente]?.focus();
    }
  }

  /** El parser del router conserva los parámetros y el fragmento al volver a elegir el MF montado. */
  destino(opcion: OpcionMenuCompuesto): UrlTree {
    return this.router.parseUrl(this.esMfMontado(opcion) ? this.rutaActual() : (opcion.ruta ?? '/'));
  }

  /** Marca un MF como activo solo después de aceptar su menú, aunque este no contenga opciones. */
  enlaceActivo(opcion: OpcionMenuCompuesto): boolean {
    if (opcion.mfId) return this.menuMfAceptado() && opcion.mfId === this.mfActivo()?.mfId;
    return opcion.clave === this.claveActiva();
  }

  /**
   * Guarda la posición de la lista y avisa al layout de la navegación. Los clics con modificadores mantienen el
   * comportamiento nativo del enlace.
   */
  seleccionarOpcion(evento: MouseEvent, opcion: OpcionMenuCompuesto): void {
    if (!this.seleccionOrdinaria(evento)) return;
    if (this.panel()) this.cerrarPanel();
    else this.guardarPosicion();
    this.focoPendiente = null;
    if (this.esMfMontado(opcion)) this.cambiarRama(this.ramaActiva());
    this.navegacionSolicitada.emit();
  }

  /** Inicio reinicia el recorrido incluso cuando el router ya está en esa misma URL. */
  irAInicio(evento: MouseEvent): void {
    if (!this.seleccionOrdinaria(evento)) return;
    this.cerrarPanel();
    this.posiciones.clear();
    this.cambiarRama([]);
    this.navegacionSolicitada.emit();
  }

  /** Muestra el menú compacto al pasar el puntero sin interrumpir la navegación por teclado. */
  anticiparPanel(evento: Event): void {
    this.mostrarPanel(evento, false);
  }

  /** Abre el panel flotante mediante clic, Enter o flecha derecha y solicita el foco para su contenido. */
  entrarPanel(evento: Event): void {
    evento.preventDefault();
    this.mostrarPanel(evento, true);
  }

  /**
   * Mantiene abierto el panel al pasar entre el origen y la lista, o mientras se restaura el foco de una fila
   * sustituida.
   */
  salirDelPanel(evento: MouseEvent | FocusEvent): void {
    if (evento.type === 'focusout' && this.focoPendiente) return;
    if (!this.panel() || this.contienePanelUOrigen(evento.relatedTarget)) return;
    if (evento.type !== 'focusout' && this.panelLateral()?.nativeElement.contains(this.documento.activeElement)) return;
    this.cerrarPanel();
  }

  /** Descarta el panel si el clic ocurrió fuera del disparador y de la navegación flotante. */
  cerrarAlPulsarFuera(evento: Event): void {
    if (this.panel() && !this.contienePanelUOrigen(evento.target)) this.cerrarPanel();
  }

  /** Cierra el panel con Escape y vuelve al disparador. */
  cerrarConEscape(evento: Event): void {
    if (!this.panel()) return;
    evento.preventDefault();
    evento.stopPropagation();
    this.cerrarPanel(true);
  }

  /**
   * Guarda el desplazamiento antes de retirar el panel flotante.
   *
   * @param restaurarFoco Devuelve el foco al disparador conectado sin volver a abrir el panel.
   */
  cerrarPanel(restaurarFoco = false): void {
    const abierto = this.panel();
    if (!abierto) return;
    this.guardarPosicion();
    this.panel.set(null);
    if (restaurarFoco && abierto.origen.isConnected) abierto.origen.focus();
  }

  /** Contiene Tab en la navegación móvil mientras el resto del portal permanece inerte. */
  contenerFocoMovil(evento: Event): void {
    if (!this.movilAbierto() || !(evento instanceof KeyboardEvent)) return;
    const controles = [...this.elemento.nativeElement.querySelectorAll<HTMLElement>('.sidebar a[href],.sidebar button')].filter(
      (nodo) => nodo.getClientRects().length && !nodo.hasAttribute('disabled'),
    );
    const primero = controles[0],
      ultimo = controles.at(-1);
    if (evento.shiftKey && this.documento.activeElement === primero) {
      evento.preventDefault();
      ultimo?.focus();
    } else if (!evento.shiftKey && this.documento.activeElement === ultimo) {
      evento.preventDefault();
      primero?.focus();
    }
  }

  /** Un MF sin menú publicado aún debe poder reintentar su ruta base. */
  private esMfMontado(opcion: OpcionMenuCompuesto): boolean {
    return !!opcion.mfId && opcion.mfId === this.mfActivo()?.mfId && opcion.hijos !== undefined;
  }

  /** Restaura el desplazamiento del nuevo nivel y, si se indicó, el foco de la opción al renderizar. */
  private cambiarRama(rama: MenuCompuesto, foco: string | null = null): void {
    this.focoPendiente = foco;
    this.restaurarLista = true;
    this.camino.set(rama.filter(esRama).map((entrada) => entrada.clave));
  }

  /** Localiza la lista en el panel flotante o en el menú expandido según la presentación activa. */
  private regionVisible(): HTMLElement | undefined {
    return this.panelLateral()?.nativeElement ?? this.elemento.nativeElement.querySelector<HTMLElement>('.rama-contenido') ?? undefined;
  }

  /** Recuerda el desplazamiento de cada nivel por separado. La clave vacía corresponde a la raíz. */
  private guardarPosicion(): void {
    this.posiciones.set(this.contexto()?.clave ?? '', this.regionVisible()?.querySelector<HTMLElement>('.opciones')?.scrollTop ?? 0);
  }

  /**
   * Ancla el panel al control del menú compacto en escritorio y conserva su posición al entrar con el teclado.
   *
   * @param evento Interacción que identifica el disparador y su posición en pantalla.
   * @param enfocarContenido Indica si el foco debe pasar a la lista al terminar el renderizado.
   */
  private mostrarPanel(evento: Event, enfocarContenido: boolean): void {
    if (
      !this.compacto() ||
      this.interaccionSuspendida() ||
      !this.opciones().length ||
      (this.documento.defaultView?.innerWidth ?? 0) < 768 ||
      !(evento.currentTarget instanceof HTMLElement)
    )
      return;
    const origen = evento.currentTarget.matches('.disparador-panel')
      ? (evento.currentTarget as HTMLButtonElement)
      : evento.currentTarget.querySelector<HTMLButtonElement>('.disparador-panel');
    if (!origen || (this.panel() && !enfocarContenido)) return;
    const limites = origen.getBoundingClientRect();
    this.restaurarLista = true;
    this.panel.set({
      origen,
      izquierda: limites.right,
      superior: this.panel()?.superior ?? limites.top,
      enfocarContenido,
    });
  }

  /** Trata el disparador y el panel como una sola región aunque estén en ramas distintas del DOM. */
  private contienePanelUOrigen(destino: EventTarget | null): boolean {
    return destino instanceof Node && !!(this.panel()?.origen.contains(destino) || this.panelLateral()?.nativeElement.contains(destino));
  }

  /** Identifica el clic principal sin modificadores que puede cerrar la navegación móvil. */
  private seleccionOrdinaria(evento: MouseEvent): boolean {
    return evento.button === 0 && !evento.ctrlKey && !evento.metaKey && !evento.shiftKey && !evento.altKey;
  }
}
