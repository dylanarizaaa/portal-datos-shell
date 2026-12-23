import { Component } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';

import { ATRIBUTOS_SCROLLBAR } from './constants/scrollbar.constants';
import { ScrollbarAutoHideDirective } from './scrollbar-auto-hide.directive';

/** Aloja zonas anidadas para comprobar qué barra responde al puntero y al teclado. */
@Component({
  template:
    '<section id="padre"><button id="fuera">Fuera</button><section id="zona" tabindex="0"><button id="dentro">Dentro</button></section></section>',
  hostDirectives: [ScrollbarAutoHideDirective],
})
class PruebaScrollbarComponent {}

/** Fija dimensiones para aislar el comportamiento de la directiva del CSS. */
function dimensionar(elemento: HTMLElement, vertical = true, horizontal = false): void {
  elemento.style.overflowY = 'auto';
  elemento.style.overflowX = 'auto';
  for (const [nombre, valor] of Object.entries({
    clientHeight: 100,
    scrollHeight: vertical ? 500 : 100,
    clientWidth: 100,
    scrollWidth: horizontal ? 500 : 100,
  }))
    Object.defineProperty(elemento, nombre, { configurable: true, value: valor });
}

/** Reproduce la propagación de los eventos de interacción salvo la de `scroll`, que se captura en el documento. */
function emitir(elemento: EventTarget, tipo: string): void {
  elemento.dispatchEvent(new Event(tipo, { bubbles: tipo !== 'scroll' }));
}

describe('ScrollbarAutoHideDirective', () => {
  let fixture: ComponentFixture<PruebaScrollbarComponent>;
  let zona: HTMLElement;
  let padre: HTMLElement;
  let raiz: HTMLElement;
  let scrollingOriginal: PropertyDescriptor | undefined;
  let estiloRaiz: string | null;
  let estiloCuerpo: string | null;
  const visible = (elemento: HTMLElement) => elemento.hasAttribute(ATRIBUTOS_SCROLLBAR.visible);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PruebaScrollbarComponent],
    }).compileComponents();
    scrollingOriginal = Object.getOwnPropertyDescriptor(document, 'scrollingElement');
    raiz = document.documentElement;
    estiloRaiz = raiz.getAttribute('style');
    estiloCuerpo = document.body.getAttribute('style');
    Object.defineProperty(document, 'scrollingElement', { configurable: true, value: raiz });
    dimensionar(raiz, false);
    jasmine.clock().install();
    spyOn(window, 'requestAnimationFrame').and.callFake((callback) => window.setTimeout(() => callback(performance.now()), 16));
    spyOn(window, 'cancelAnimationFrame').and.callFake((id) => window.clearTimeout(id));
    fixture = TestBed.createComponent(PruebaScrollbarComponent);
    fixture.detectChanges();
    zona = fixture.nativeElement.querySelector('#zona');
    padre = fixture.nativeElement.querySelector('#padre');
    dimensionar(zona);
    dimensionar(padre);
  });

  afterEach(() => {
    fixture.destroy();
    TestBed.resetTestingModule();
    jasmine.clock().uninstall();
    if (scrollingOriginal) Object.defineProperty(document, 'scrollingElement', scrollingOriginal);
    else Reflect.deleteProperty(document, 'scrollingElement');
    for (const propiedad of ['clientHeight', 'scrollHeight', 'clientWidth', 'scrollWidth']) Reflect.deleteProperty(raiz, propiedad);
    if (estiloRaiz === null) raiz.removeAttribute('style');
    else raiz.setAttribute('style', estiloRaiz);
    if (estiloCuerpo === null) document.body.removeAttribute('style');
    else document.body.setAttribute('style', estiloCuerpo);
  });

  it('activa solo el ancestro desplazable más cercano y lo oculta exactamente tras 1500 ms', () => {
    emitir(zona.querySelector('button')!, 'pointerover');
    expect(visible(zona)).toBe(true);
    expect(visible(padre)).toBe(false);
    jasmine.clock().tick(1_499);
    expect(visible(zona)).toBe(true);
    jasmine.clock().tick(1);
    expect(visible(zona)).toBe(false);
    expect(zona.style.overflowY).toBe('auto');
  });

  it('reinicia el plazo por actividad y mantiene independientes los plazos de distintas zonas', () => {
    emitir(zona, 'wheel');
    jasmine.clock().tick(1_000);
    emitir(padre, 'scroll');
    emitir(zona, 'pointerover');
    jasmine.clock().tick(1_000);
    emitir(zona, 'scroll');
    jasmine.clock().tick(500);
    expect(visible(padre)).toBe(false);
    expect(visible(zona)).toBe(true);
    jasmine.clock().tick(1_000);
    expect(visible(zona)).toBe(false);
  });

  it('captura el scroll no propagado, admite ambos ejes y excluye overflow hidden', () => {
    dimensionar(zona, false, true);
    emitir(zona, 'scroll');
    expect(visible(zona)).toBe(true);
    jasmine.clock().tick(1_500);
    zona.style.overflowX = 'hidden';
    emitir(zona, 'pointerover');
    expect(visible(zona)).toBe(false);
    expect(visible(padre)).toBe(true);
  });

  it('mantiene visible la zona usada con teclado hasta que el foco sale, sin cancelar las teclas', () => {
    zona.focus();
    const tecla = new KeyboardEvent('keydown', {
      key: 'ArrowDown',
      bubbles: true,
      cancelable: true,
    });
    zona.dispatchEvent(tecla);
    jasmine.clock().tick(3_000);
    expect(visible(zona)).toBe(true);
    expect(tecla.defaultPrevented).toBe(false);
    (fixture.nativeElement.querySelector('#fuera') as HTMLButtonElement).focus();
    jasmine.clock().tick(1_500);
    expect(visible(zona)).toBe(false);
  });

  it('conserva la barra durante una pulsación y comienza el plazo al soltar o cancelar', () => {
    emitir(zona, 'pointerdown');
    jasmine.clock().tick(3_000);
    expect(visible(zona)).toBe(true);
    emitir(window, 'pointerup');
    jasmine.clock().tick(1_500);
    expect(visible(zona)).toBe(false);
    emitir(zona, 'pointerdown');
    emitir(window, 'pointercancel');
    jasmine.clock().tick(1_500);
    expect(visible(zona)).toBe(false);
  });

  it('normaliza el scroll del documento y respeta el bloqueo de fondo de los modales', () => {
    dimensionar(raiz);
    emitir(document, 'scroll');
    expect(visible(raiz)).toBe(true);
    jasmine.clock().tick(1_500);
    document.body.style.overflowY = 'hidden';
    document.body.style.overflowX = 'hidden';
    emitir(document, 'scroll');
    expect(visible(raiz)).toBe(false);
  });

  it('atiende zonas agregadas después y retira el estado cuando se desmonta una zona enfocada', () => {
    const remota = document.createElement('section');
    remota.tabIndex = 0;
    fixture.nativeElement.appendChild(remota);
    dimensionar(remota);
    remota.focus();
    remota.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(visible(remota)).toBe(true);
    remota.remove();
    jasmine.clock().tick(1_500);
    expect(visible(remota)).toBe(false);
  });

  it('reactiva por movimiento y limpia eventos, atributos y frames al destruirse', () => {
    emitir(zona, 'pointermove');
    jasmine.clock().tick(20);
    expect(visible(zona)).toBe(true);
    emitir(zona, 'pointermove');
    fixture.destroy();
    jasmine.clock().tick(5_000);
    emitir(zona, 'scroll');
    expect(visible(zona)).toBe(false);
    expect(raiz.hasAttribute(ATRIBUTOS_SCROLLBAR.automatico)).toBe(false);
  });
});
