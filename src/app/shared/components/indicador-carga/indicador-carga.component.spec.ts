import { Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { TipoModal, type SolicitudModal } from '@inter/mf-contrato';

import { ModalComponent } from '../modal/modal.component';
import { IndicadorCargaComponent } from './indicador-carga.component';

/** Mantiene ambos diálogos en un documento real durante su sustitución. */
@Component({
  imports: [IndicadorCargaComponent, ModalComponent],
  template: `
    <div [attr.inert]="confirmando() || cargando() ? '' : null">
      <button type="button">Iniciar proceso del MF</button>
    </div>
    <app-indicador-carga [visible]="cargando()" />
    @if (confirmando()) {
      <app-modal [solicitud]="solicitud" />
    }
  `,
})
class SustitucionDialogosPruebaComponent {
  readonly cargando = signal(false);
  readonly confirmando = signal(false);
  readonly solicitud = {
    tipo: TipoModal.Confirmacion,
    titulo: 'Confirmar proceso',
    texto: 'La carga continúa después de confirmar.',
  } satisfies SolicitudModal;
}

describe('IndicadorCargaComponent', () => {
  let fixture: ComponentFixture<IndicadorCargaComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [IndicadorCargaComponent, SustitucionDialogosPruebaComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(IndicadorCargaComponent);
  });

  afterEach(() => TestBed.resetTestingModule());

  /** Activa la carga y devuelve el diálogo una vez estabilizado el foco. */
  async function mostrar(): Promise<HTMLElement> {
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    await fixture.whenStable();
    const dialogo: HTMLElement | null = fixture.nativeElement.querySelector('[role="dialog"]');
    if (!dialogo) throw new Error('La carga visible debe representar un diálogo.');
    return dialogo;
  }

  it('usa el mensaje visible como nombre del diálogo mientras dura la carga', async () => {
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeNull();

    const dialogo = await mostrar();
    expect(dialogo.getAttribute('aria-modal')).toBe('true');
    const mensaje = dialogo.querySelector('p')!;
    expect(mensaje.textContent).toBe('Cargando información');
    expect(dialogo.getAttribute('aria-labelledby')).toBe(mensaje.id);

    fixture.componentRef.setInput('visible', false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Cargando información');
  });

  it('conserva el foco dentro del diálogo sin controles y lo restaura al terminar', async () => {
    const origen = document.createElement('button');
    origen.textContent = 'Ejecutar operación';
    document.body.appendChild(origen);
    origen.focus();

    try {
      const dialogo = await mostrar();
      expect(document.activeElement).toBe(dialogo);

      for (const shiftKey of [false, true]) {
        const evento = new KeyboardEvent('keydown', {
          key: 'Tab',
          shiftKey,
          bubbles: true,
          cancelable: true,
        });
        dialogo.dispatchEvent(evento);
        expect(evento.defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(dialogo);
      }

      fixture.componentRef.setInput('visible', false);
      fixture.detectChanges();
      await fixture.whenStable();
      expect(document.activeElement).toBe(origen);
    } finally {
      origen.remove();
    }
  });

  it('no se cierra con Escape ni al pulsar el fondo mientras continúa la carga', async () => {
    const dialogo = await mostrar();
    const escape = new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
      cancelable: true,
    });
    dialogo.dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(true);

    const fondo = dialogo.parentElement;
    if (!fondo) throw new Error('El diálogo debe tener un fondo de bloqueo.');
    const pulsarFondo = new Event('pointerdown', { bubbles: true, cancelable: true });
    fondo.dispatchEvent(pulsarFondo);
    fondo.click();
    fixture.detectChanges();

    expect(pulsarFondo.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(dialogo);
    expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBe(dialogo);
    expect(dialogo.querySelector('button')).toBeNull();
  });

  it('retirar una confirmación tardía no roba el foco de la carga y conserva el origen del MF', async () => {
    const anfitrion = TestBed.createComponent(SustitucionDialogosPruebaComponent);
    anfitrion.detectChanges();
    const origen: HTMLButtonElement = anfitrion.nativeElement.querySelector('button');
    origen.focus();

    anfitrion.componentInstance.confirmando.set(true);
    anfitrion.detectChanges();
    await anfitrion.whenStable();
    expect(anfitrion.nativeElement.querySelector('app-modal').contains(document.activeElement)).toBe(true);

    anfitrion.componentInstance.cargando.set(true);
    anfitrion.detectChanges();
    await anfitrion.whenStable();
    const carga: HTMLElement = anfitrion.nativeElement.querySelector('app-indicador-carga [role="dialog"]');
    expect(document.activeElement).toBe(carga);

    anfitrion.componentInstance.confirmando.set(false);
    anfitrion.detectChanges();
    await anfitrion.whenStable();
    expect(document.activeElement).toBe(carga);

    anfitrion.componentInstance.cargando.set(false);
    anfitrion.detectChanges();
    await anfitrion.whenStable();
    expect(document.activeElement).toBe(origen);
  });

  it('conserva el origen al sustituir confirmación por carga en el mismo render con el fondo inert', async () => {
    const anfitrion = TestBed.createComponent(SustitucionDialogosPruebaComponent);
    anfitrion.detectChanges();
    const origen: HTMLButtonElement = anfitrion.nativeElement.querySelector('button');
    origen.focus();

    anfitrion.componentInstance.confirmando.set(true);
    anfitrion.detectChanges();
    await anfitrion.whenStable();
    expect(origen.closest('[inert]')).not.toBeNull();
    expect(anfitrion.nativeElement.querySelector('app-modal').contains(document.activeElement)).toBe(true);

    anfitrion.componentInstance.confirmando.set(false);
    anfitrion.componentInstance.cargando.set(true);
    anfitrion.detectChanges();
    await anfitrion.whenStable();
    expect(anfitrion.nativeElement.querySelector('app-modal')).toBeNull();
    const carga: HTMLElement = anfitrion.nativeElement.querySelector('app-indicador-carga [role="dialog"]');
    expect(document.activeElement).toBe(carga);
    expect(origen.closest('[inert]')).not.toBeNull();

    anfitrion.componentInstance.cargando.set(false);
    anfitrion.detectChanges();
    await anfitrion.whenStable();
    expect(origen.closest('[inert]')).toBeNull();
    expect(document.activeElement).toBe(origen);
  });
});
