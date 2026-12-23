import { DOCUMENT } from '@angular/common';
import { AfterViewInit, Directive, inject, NgZone, OnDestroy } from '@angular/core';
import { ATRIBUTOS_SCROLLBAR, SCROLLBAR_INACTIVIDAD_MS } from './constants/scrollbar.constants';

/**
 * Gestiona las barras nativas del Shell y de los MF que comparten el documento. Delega los eventos en la raíz y
 * modifica únicamente los atributos de presentación.
 */
@Directive({ selector: '[appScrollbarAutoHide]' })
export class ScrollbarAutoHideDirective implements AfterViewInit, OnDestroy {
  private readonly documento = inject(DOCUMENT);
  private readonly zonaAngular = inject(NgZone);
  private readonly ventana = this.documento.defaultView;
  private readonly visibles = new Map<HTMLElement, number>();
  private readonly retirarListeners: (() => void)[] = [];
  private zonaTeclado: HTMLElement | null = null;
  private zonaArrastre: HTMLElement | null = null;
  private usandoTeclado = false;
  private framePuntero: number | null = null;
  private objetivoPuntero: EventTarget | null = null;
  private iniciado = false;

  /** Instala una sola vez por documento los eventos de desplazamiento, teclado y puntero fuera de la zona de Angular. */
  ngAfterViewInit(): void {
    if (!this.ventana || this.documento.documentElement.hasAttribute(ATRIBUTOS_SCROLLBAR.automatico)) return;
    this.iniciado = true;
    this.documento.documentElement.setAttribute(ATRIBUTOS_SCROLLBAR.automatico, '');
    this.zonaAngular.runOutsideAngular(() => {
      this.escuchar(this.documento, 'scroll', (evento) => this.activar(this.buscarZona(evento.target)));
      this.escuchar(this.documento, 'wheel', (evento) => {
        this.liberarTeclado();
        this.activar(this.buscarZona(evento.target));
      });
      this.escuchar(this.documento, 'pointerover', (evento) => this.activar(this.buscarZona(evento.target)));
      this.escuchar(this.documento, 'pointermove', (evento) => this.moverPuntero(evento.target));
      this.escuchar(this.documento, 'pointerdown', (evento) => {
        this.liberarTeclado();
        this.zonaArrastre = this.buscarZona(evento.target);
        this.activar(this.zonaArrastre);
      });
      this.escuchar(this.ventana!, 'pointerup', () => this.soltarPuntero());
      this.escuchar(this.ventana!, 'pointercancel', () => this.soltarPuntero());
      this.escuchar(this.documento, 'keydown', (evento) => {
        this.usandoTeclado = true;
        this.enfocarZona(this.buscarZona(evento.target));
      });
      this.escuchar(this.documento, 'focusin', (evento) => {
        const zona = this.buscarZona(evento.target);
        if (this.usandoTeclado || (evento.target instanceof Element && evento.target.matches(':focus-visible'))) {
          this.enfocarZona(zona);
        } else this.activar(zona);
      });
      this.escuchar(this.documento, 'focusout', (evento) => {
        const destino = (evento as FocusEvent).relatedTarget;
        if (this.zonaTeclado && (!(destino instanceof Node) || !this.zonaTeclado.contains(destino))) {
          const anterior = this.zonaTeclado;
          this.zonaTeclado = null;
          this.activar(anterior);
        }
      });
      this.escuchar(this.ventana!, 'blur', () => {
        this.liberarTeclado();
        this.soltarPuntero();
      });
    });
  }

  /** Retira los escuchadores, cancela las tareas pendientes y elimina los marcadores de las zonas activas. */
  ngOnDestroy(): void {
    if (!this.iniciado) return;
    this.iniciado = false;
    this.retirarListeners.forEach((retirar) => retirar());
    if (this.framePuntero !== null) this.ventana?.cancelAnimationFrame(this.framePuntero);
    for (const elemento of this.visibles.keys()) this.ocultar(elemento);
    this.zonaTeclado = this.zonaArrastre = null;
    this.objetivoPuntero = null;
    this.documento.documentElement.removeAttribute(ATRIBUTOS_SCROLLBAR.automatico);
  }

  /** Registra un evento pasivo en captura para detectar también el desplazamiento de contenedores que no lo propagan. */
  private escuchar(objetivo: Document | Window, tipo: string, accion: (evento: Event) => void): void {
    objetivo.addEventListener(tipo, accion, { capture: true, passive: true });
    this.retirarListeners.push(() => objetivo.removeEventListener(tipo, accion, true));
  }

  /** Agrupa los movimientos de cada fotograma y da prioridad a la zona donde empezó el arrastre. */
  private moverPuntero(objetivo: EventTarget | null): void {
    this.objetivoPuntero = objetivo;
    if (this.framePuntero !== null) return;
    this.framePuntero = this.ventana!.requestAnimationFrame(() => {
      this.framePuntero = null;
      const objetivoActual = this.objetivoPuntero;
      this.objetivoPuntero = null;
      this.liberarTeclado();
      this.activar(this.zonaArrastre ?? this.buscarZona(objetivoActual));
    });
  }

  /** Mantiene visible la barra de la zona enfocada y reinicia la cuenta de inactividad de la anterior. */
  private enfocarZona(zona: HTMLElement | null): void {
    const anterior = this.zonaTeclado;
    this.zonaTeclado = zona;
    if (anterior && anterior !== zona) this.activar(anterior);
    this.activar(zona);
  }

  /** Al volver al puntero o salir de la ventana, permite que la barra de la zona enfocada se oculte por inactividad. */
  private liberarTeclado(): void {
    this.usandoTeclado = false;
    const anterior = this.zonaTeclado;
    this.zonaTeclado = null;
    this.activar(anterior);
  }

  /** Reinicia la espera de inactividad cuando termina o se cancela el arrastre. */
  private soltarPuntero(): void {
    const anterior = this.zonaArrastre;
    this.zonaArrastre = null;
    this.activar(anterior);
  }

  /**
   * Renueva el temporizador de una sola zona. Mientras se arrastra o se usa el teclado, comprueba periódicamente
   * que la zona siga conectada, incluso si el MF se retira sin emitir `focusout`.
   */
  private activar(elemento: HTMLElement | null): void {
    if (!elemento || !elemento.isConnected || !this.iniciado) return;
    const anterior = this.visibles.get(elemento);
    if (anterior !== undefined) this.ventana!.clearTimeout(anterior);
    if (!elemento.hasAttribute(ATRIBUTOS_SCROLLBAR.visible)) elemento.setAttribute(ATRIBUTOS_SCROLLBAR.visible, '');
    this.visibles.set(
      elemento,
      this.ventana!.setTimeout(() => {
        if (
          elemento.isConnected &&
          (elemento === this.zonaArrastre || (elemento === this.zonaTeclado && elemento.contains(this.documento.activeElement)))
        ) {
          this.activar(elemento);
        } else {
          if (elemento === this.zonaTeclado) this.zonaTeclado = null;
          if (elemento === this.zonaArrastre) this.zonaArrastre = null;
          this.ocultar(elemento);
        }
      }, SCROLLBAR_INACTIVIDAD_MS),
    );
  }

  /** Cancela el temporizador de la zona y retira su marca de visibilidad sin alterar el desplazamiento. */
  private ocultar(elemento: HTMLElement): void {
    const temporizador = this.visibles.get(elemento);
    if (temporizador !== undefined) this.ventana?.clearTimeout(temporizador);
    elemento.removeAttribute(ATRIBUTOS_SCROLLBAR.visible);
    this.visibles.delete(elemento);
  }

  /**
   * Busca el contenedor desplazable más cercano al evento y utiliza `scrollingElement` para la ventana o el
   * documento.
   */
  private buscarZona(objetivo: EventTarget | null): HTMLElement | null {
    let elemento: Element | null =
      objetivo === this.documento || objetivo === this.ventana
        ? this.documento.scrollingElement
        : objetivo instanceof Element
          ? objetivo
          : objetivo instanceof Node
            ? objetivo.parentElement
            : null;
    while (elemento) {
      if (elemento instanceof HTMLElement && this.esDesplazable(elemento)) return elemento;
      elemento = elemento.parentElement;
    }
    return null;
  }

  /**
   * Comprueba el desbordamiento permitido en ambos ejes con un píxel de tolerancia. Para la página considera
   * también los bloqueos de desplazamiento de `body`.
   */
  private esDesplazable(elemento: HTMLElement): boolean {
    const vertical = elemento.clientHeight > 0 && elemento.scrollHeight > elemento.clientHeight + 1;
    const horizontal = elemento.clientWidth > 0 && elemento.scrollWidth > elemento.clientWidth + 1;
    if (!vertical && !horizontal) return false;
    const estilo = this.ventana!.getComputedStyle(elemento);
    const ejeY = estilo.overflowY || estilo.overflow;
    const ejeX = estilo.overflowX || estilo.overflow;
    if (elemento === this.documento.scrollingElement) {
      const cuerpo = this.ventana!.getComputedStyle(this.documento.body);
      return (
        (vertical && !/hidden|clip/.test(ejeY + (cuerpo.overflowY || cuerpo.overflow))) ||
        (horizontal && !/hidden|clip/.test(ejeX + (cuerpo.overflowX || cuerpo.overflow)))
      );
    }
    return (vertical && /auto|scroll|overlay/.test(ejeY)) || (horizontal && /auto|scroll|overlay/.test(ejeX));
  }
}
