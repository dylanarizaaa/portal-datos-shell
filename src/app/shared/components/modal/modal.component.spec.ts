import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { ResultadoModal, TipoModal, type SolicitudModal } from '@inter/mf-contrato';

import { ModalComponent } from './modal.component';

describe('ModalComponent', () => {
  let fixture: ComponentFixture<ModalComponent>;
  const confirmacion: SolicitudModal = {
    tipo: TipoModal.Confirmacion,
    titulo: 'Eliminar registro',
    texto: 'Esta operación requiere tu confirmación.',
    etiquetaConfirmar: 'Eliminar',
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [ModalComponent] }).compileComponents();
    fixture = TestBed.createComponent(ModalComponent);
  });

  afterEach(() => TestBed.resetTestingModule());

  /** Vincula la solicitud y su identidad de cola a la misma instancia de la vista. */
  async function mostrar(solicitud: SolicitudModal, identificador = 'primero'): Promise<void> {
    fixture.componentRef.setInput('solicitud', solicitud);
    fixture.componentRef.setInput('identificador', identificador);
    fixture.detectChanges();
    await fixture.whenStable();
  }

  /** Localiza una acción por el texto visible y falla si la solicitud no la ofrece. */
  function boton(texto: string): HTMLButtonElement {
    const encontrado = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find(
      (elemento) => elemento.textContent?.trim() === texto,
    );
    if (!encontrado) throw new Error('No existe el botón ' + texto);
    return encontrado;
  }

  it('usa la etiqueta contextual y emite una única confirmación explícita', async () => {
    const resultados: ResultadoModal[] = [];
    fixture.componentInstance.resultado.subscribe((resultado) => resultados.push(resultado));
    await mostrar(confirmacion);

    boton('Eliminar').click();
    boton('Eliminar').click();

    expect(resultados).toEqual([ResultadoModal.Confirmado]);
  });

  for (const { tipo, esperado } of [
    { tipo: TipoModal.Confirmacion, esperado: ResultadoModal.Cancelado },
    { tipo: TipoModal.Exito, esperado: ResultadoModal.Cerrado },
    { tipo: TipoModal.Informacion, esperado: ResultadoModal.Cerrado },
    { tipo: TipoModal.Error, esperado: ResultadoModal.Cerrado },
  ]) {
    it(`Escape conserva la respuesta del contrato para ${tipo}`, async () => {
      const resultados: ResultadoModal[] = [];
      fixture.componentInstance.resultado.subscribe((resultado) => resultados.push(resultado));
      await mostrar({ tipo, titulo: confirmacion.titulo, texto: confirmacion.texto });

      fixture.nativeElement.querySelector('[role="dialog"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

      expect(resultados).toEqual([esperado]);
    });
  }

  for (const { tipo, esperado } of [
    { tipo: TipoModal.Confirmacion, esperado: ResultadoModal.Cancelado },
    { tipo: TipoModal.Exito, esperado: ResultadoModal.Cerrado },
    { tipo: TipoModal.Informacion, esperado: ResultadoModal.Cerrado },
    { tipo: TipoModal.Error, esperado: ResultadoModal.Cerrado },
  ]) {
    it(`el cierre independiente responde una sola vez para ${tipo}`, async () => {
      const resultados: ResultadoModal[] = [];
      fixture.componentInstance.resultado.subscribe((resultado) => resultados.push(resultado));
      await mostrar({ tipo, titulo: confirmacion.titulo, texto: confirmacion.texto });
      const cierre = fixture.nativeElement.querySelector('[aria-label="Cerrar diálogo"]') as HTMLButtonElement;
      cierre.click();
      cierre.click();
      expect(resultados).toEqual([esperado]);
      const dialogo = fixture.nativeElement.querySelector('[role="dialog"]') as HTMLElement;
      const mensaje = dialogo.querySelector('p')!;
      expect(dialogo.getAttribute('aria-describedby')).toBe(mensaje.id);
      expect(mensaje.textContent).toBe(confirmacion.texto);
    });
  }

  for (const { tipo, etiqueta } of [
    { tipo: TipoModal.Exito, etiqueta: 'Entendido' },
    { tipo: TipoModal.Informacion, etiqueta: 'Entendido' },
    { tipo: TipoModal.Error, etiqueta: 'Cerrar' },
  ]) {
    it(`un modal ${tipo} solo devuelve Cerrado`, async () => {
      const resultados: ResultadoModal[] = [];
      fixture.componentInstance.resultado.subscribe((resultado) => resultados.push(resultado));
      await mostrar({ tipo, titulo: 'Resultado', texto: 'Operación terminada.' });

      expect(fixture.nativeElement.textContent).not.toContain('Cancelar');
      boton(etiqueta).click();

      expect(resultados).toEqual([ResultadoModal.Cerrado]);
    });
  }

  it('presenta el contenido como texto plano', async () => {
    await mostrar({
      tipo: TipoModal.Informacion,
      titulo: '<strong>Información</strong>',
      texto: '<img src=x onerror=alert(1)>',
    });

    expect(fixture.nativeElement.querySelector('strong')).toBeNull();
    expect(fixture.nativeElement.querySelector('img')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('<img src=x onerror=alert(1)>');
  });

  it('reinicia una nueva solicitud aunque reutilice el mismo contenido', async () => {
    const resultados: ResultadoModal[] = [];
    fixture.componentInstance.resultado.subscribe((resultado) => resultados.push(resultado));
    await mostrar(confirmacion);
    boton('Cancelar').click();

    await mostrar(confirmacion, 'segundo');
    boton('Eliminar').click();

    expect(resultados).toEqual([ResultadoModal.Cancelado, ResultadoModal.Confirmado]);
  });

  it('evita que pulsar el fondo saque el foco sin interferir con los controles', async () => {
    await mostrar(confirmacion);
    const fondo: HTMLElement = fixture.nativeElement.querySelector('[role="dialog"]').parentElement;
    const pulsarFondo = new Event('pointerdown', { bubbles: true, cancelable: true });
    fondo.dispatchEvent(pulsarFondo);
    expect(pulsarFondo.defaultPrevented).toBe(true);

    const pulsarControl = new Event('pointerdown', { bubbles: true, cancelable: true });
    boton('Cancelar').dispatchEvent(pulsarControl);
    expect(pulsarControl.defaultPrevented).toBe(false);
  });

  it('mantiene Tab dentro del diálogo y restaura el foco al retirarlo', async () => {
    const origen = document.createElement('button');
    origen.textContent = 'Abrir';
    document.body.appendChild(origen);
    origen.focus();

    try {
      await mostrar(confirmacion);
      expect(document.activeElement).toBe(boton('Cancelar'));

      const controles = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>);
      const primero = controles[0];
      const ultimo = controles.at(-1);
      if (!primero || !ultimo) throw new Error('El diálogo debe ofrecer controles de cierre.');
      primero.focus();
      primero.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true }));
      expect(document.activeElement).toBe(ultimo);

      ultimo.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
      expect(document.activeElement).toBe(primero);

      fixture.componentRef.setInput('solicitud', null);
      fixture.detectChanges();
      await fixture.whenStable();
      expect(document.activeElement).toBe(origen);
    } finally {
      origen.remove();
    }
  });
});
