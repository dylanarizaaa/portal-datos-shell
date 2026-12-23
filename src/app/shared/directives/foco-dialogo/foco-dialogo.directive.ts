import { AfterViewInit, Directive, ElementRef, HostListener, Input, OnChanges, OnDestroy, inject, output } from '@angular/core';
import { DOCUMENT } from '@angular/common';

/**
 * Mantiene el foco y el teclado dentro de un diálogo mientras está montado.
 * Escucha su propio contenedor para no competir con otro diálogo superpuesto.
 */
@Directive({
  selector: '[appFocoDialogo]',
  standalone: true,
})
export class FocoDialogoDirective implements AfterViewInit, OnChanges, OnDestroy {
  private static readonly origenesFoco = new WeakMap<Element, Element | null>();
  private static readonly origenesTransitorios = new WeakMap<Document, HTMLElement>();
  private readonly elemento = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly documento = inject(DOCUMENT);
  private readonly focoAnterior = this.resolverOrigen(this.documento.activeElement);
  private iniciado = false;
  private destruido = false;

  /** Cambiar la identidad reinicia el foco al sustituir el contenido del diálogo. */
  @Input('appFocoDialogo') contexto: unknown;

  /** Delega en el diálogo la decisión de cómo responder a Escape. */
  readonly escapeSolicitado = output<void>();

  /** Registra el origen del foco en un mapa débil para que el diálogo que lo sustituya pueda recuperarlo. */
  constructor() {
    FocoDialogoDirective.origenesFoco.set(this.elemento.nativeElement, this.focoAnterior);
  }

  /** Programa el foco inicial una vez disponibles los controles del diálogo. */
  ngAfterViewInit(): void {
    this.iniciado = true;
    this.programarFoco();
  }

  /** Reinicia el foco al sustituir una solicitud en el mismo diálogo después del primer renderizado. */
  ngOnChanges(): void {
    if (this.iniciado) this.programarFoco();
  }

  /**
   * Devuelve el foco al control de origen si sigue conectado y nadie más ha tomado el foco. Si el fondo permanece
   * inerte, conserva el origen durante una microtarea para el diálogo siguiente.
   */
  ngOnDestroy(): void {
    this.destruido = true;
    const actual = this.documento.activeElement;
    if (actual && actual !== this.documento.body && !this.elemento.nativeElement.contains(actual)) {
      return;
    }
    if (this.focoAnterior instanceof HTMLElement && this.focoAnterior.isConnected) {
      if (this.focoAnterior.closest('[inert]')) {
        const origen = this.focoAnterior;
        FocoDialogoDirective.origenesTransitorios.set(this.documento, origen);
        queueMicrotask(() => {
          if (FocoDialogoDirective.origenesTransitorios.get(this.documento) === origen) {
            FocoDialogoDirective.origenesTransitorios.delete(this.documento);
          }
        });
      } else {
        this.focoAnterior.focus();
      }
    }
  }

  /** Escape solicita cierre y Tab recorre únicamente los controles de este diálogo. */
  @HostListener('keydown', ['$event'])
  gestionarTeclado(evento: KeyboardEvent): void {
    if (evento.key === 'Escape') {
      evento.preventDefault();
      evento.stopPropagation();
      this.escapeSolicitado.emit();
      return;
    }

    if (evento.key !== 'Tab') return;
    const controles = this.obtenerControles();
    const primero = controles[0];
    const ultimo = controles.at(-1);
    if (!primero || !ultimo) {
      evento.preventDefault();
      this.elemento.nativeElement.focus();
      return;
    }

    const actual = this.documento.activeElement;
    if (evento.shiftKey && (actual === primero || actual === this.elemento.nativeElement)) {
      evento.preventDefault();
      ultimo.focus();
    } else if (!evento.shiftKey && (actual === ultimo || actual === this.elemento.nativeElement)) {
      evento.preventDefault();
      primero.focus();
    }
  }

  /**
   * Espera una microtarea para enfocar el control preferido, el primer control disponible o el propio diálogo.
   * Omite la operación si la vista ya se destruyó.
   */
  private programarFoco(): void {
    queueMicrotask(() => {
      if (this.destruido) return;
      const preferido = this.elemento.nativeElement.querySelector<HTMLElement>('[data-foco-inicial]');
      (preferido ?? this.obtenerControles()[0] ?? this.elemento.nativeElement).focus();
    });
  }

  /** Hereda el origen externo del diálogo previo, incluso durante el hueco de su sustitución. */
  private resolverOrigen(actual: Element | null): Element | null {
    if (actual === null || actual === this.documento.body) {
      const transitorio = FocoDialogoDirective.origenesTransitorios.get(this.documento);
      FocoDialogoDirective.origenesTransitorios.delete(this.documento);
      if (transitorio?.isConnected) return transitorio;
    }
    let ancestro = actual;
    while (ancestro) {
      if (FocoDialogoDirective.origenesFoco.has(ancestro)) {
        return FocoDialogoDirective.origenesFoco.get(ancestro) ?? null;
      }
      ancestro = ancestro.parentElement;
    }
    return actual;
  }

  /** Obtiene los controles en orden del DOM y excluye los ocultos mediante `hidden` o `aria-hidden`. */
  private obtenerControles(): HTMLElement[] {
    return Array.from(
      this.elemento.nativeElement.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), ' +
          'textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    ).filter((control) => !control.hidden && control.getAttribute('aria-hidden') !== 'true');
  }
}
