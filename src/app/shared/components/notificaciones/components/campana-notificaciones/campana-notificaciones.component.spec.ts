import { TestBed } from '@angular/core/testing';

import { CampanaNotificacionesComponent } from './campana-notificaciones.component';

describe('CampanaNotificacionesComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('relaciona la campana con el panel y comunica contador y apertura sin semántica modal', async () => {
    await TestBed.configureTestingModule({
      imports: [CampanaNotificacionesComponent],
    }).compileComponents();
    const fixture = TestBed.createComponent(CampanaNotificacionesComponent);
    let solicitudes = 0;
    fixture.componentInstance.abrirSolicitado.subscribe(() => solicitudes++);
    fixture.detectChanges();
    const boton: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    expect(boton.id).toBe('campana-notificaciones');
    expect(boton.getAttribute('aria-controls')).toBe('panel-notificaciones');
    expect(boton.hasAttribute('aria-haspopup')).toBe(false);
    expect(boton.getAttribute('aria-label')).toContain('ninguna sin leer');
    expect(boton.querySelector('.contador')).toBeNull();

    fixture.componentRef.setInput('contador', 2);
    fixture.componentRef.setInput('abierta', true);
    fixture.detectChanges();
    expect(boton.getAttribute('aria-label')).toBe('Cerrar notificaciones, 2 notificaciones sin leer');
    expect(boton.getAttribute('aria-expanded')).toBe('true');
    boton.click();
    expect(solicitudes).toBe(1);
  });

  it('limita la etiqueta visual a 99+ y conserva la cantidad real en el nombre accesible', async () => {
    await TestBed.configureTestingModule({
      imports: [CampanaNotificacionesComponent],
    }).compileComponents();
    const fixture = TestBed.createComponent(CampanaNotificacionesComponent);
    fixture.componentRef.setInput('contador', 99);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.contador').textContent.trim()).toBe('99');

    fixture.componentRef.setInput('contador', 145);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.contador').textContent.trim()).toBe('99+');
    expect(fixture.nativeElement.querySelector('button').getAttribute('aria-label')).toContain('145 notificaciones sin leer');
  });

  it('permanece visible pero no solicita apertura cuando la fuente real está deshabilitada', async () => {
    await TestBed.configureTestingModule({
      imports: [CampanaNotificacionesComponent],
    }).compileComponents();
    const fixture = TestBed.createComponent(CampanaNotificacionesComponent);
    let solicitudes = 0;
    fixture.componentInstance.abrirSolicitado.subscribe(() => solicitudes++);
    fixture.componentRef.setInput('deshabilitada', true);
    fixture.detectChanges();
    const boton: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    expect(boton.disabled).toBe(true);
    expect(boton.getAttribute('aria-label')).toBe('Notificaciones no disponibles');
    boton.click();
    expect(solicitudes).toBe(0);
  });
});
