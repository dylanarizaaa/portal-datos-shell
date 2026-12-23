import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { NivelNotificacion } from '@inter/mf-contrato';

import type { NotificacionVista } from '../../models/notificacion-vista.model';
import { BandejaNotificacionesComponent } from './bandeja-notificaciones.component';

const notificaciones: readonly NotificacionVista[] = ['planeacion', 'datos'].map((mfId) => ({
  clave: mfId + ':mismo-id',
  leida: false,
  notificacion: {
    id: 'mismo-id',
    titulo: 'Resultado ' + mfId,
    texto: 'Proceso terminado.',
    nivel: NivelNotificacion.Informacion,
  },
}));

describe('BandejaNotificacionesComponent', () => {
  let fixture: ComponentFixture<BandejaNotificacionesComponent>;
  const controlesExternos: HTMLElement[] = [];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BandejaNotificacionesComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(BandejaNotificacionesComponent);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    controlesExternos.splice(0).forEach((control) => control.remove());
  });

  /** Añade un control externo para simular el origen o destino del foco y lo registra para su limpieza. */
  function agregarControl(id: string): HTMLButtonElement {
    const control = document.createElement('button');
    control.id = id;
    control.textContent = id;
    document.body.appendChild(control);
    controlesExternos.push(control);
    return control;
  }

  /** Muestra la bandeja y espera a que se puedan consultar sus controles. */
  async function abrir(): Promise<void> {
    fixture.componentRef.setInput('abierta', true);
    fixture.detectChanges();
    await fixture.whenStable();
  }

  it('presenta una región desplegable con vacío compacto y sin elementos de diálogo o pestañas', async () => {
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#panel-notificaciones')).toBeNull();
    await abrir();

    const panel: HTMLElement = fixture.nativeElement.querySelector('#panel-notificaciones');
    expect(panel.getAttribute('role')).toBe('region');
    expect(panel.getAttribute('aria-label')).toBe('Notificaciones');
    expect(panel.hasAttribute('aria-modal')).toBe(false);
    expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[role="tablist"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('.fondo')).toBeNull();
    expect(panel.querySelector('button')).toBeNull();
    expect(panel.textContent).toContain('Aquí aparecerán las novedades de tus aplicaciones.');
    expect(panel.querySelector('app-estado-contenido [aria-label="Sin notificaciones"]')).not.toBeNull();
  });

  it('al abrir conserva el foco actual y permite Tab sin capturarlo', async () => {
    const origen = agregarControl('control-anterior');
    origen.focus();
    await abrir();
    expect(document.activeElement).toBe(origen);

    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    fixture.nativeElement.querySelector('#panel-notificaciones').dispatchEvent(tab);
    expect(tab.defaultPrevented).toBe(false);
  });

  it('muestra el conteo de la campana sin modificar los registros recibidos', async () => {
    fixture.componentRef.setInput('notificaciones', notificaciones);
    fixture.componentRef.setInput('sinLeer', 2);
    await abrir();
    expect(fixture.nativeElement.querySelector('.conteo').textContent.trim()).toBe('2 sin leer');
    fixture.componentRef.setInput('sinLeer', 1);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.conteo').textContent.trim()).toBe('1 sin leer');
    fixture.componentRef.setInput('sinLeer', 0);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.conteo')).toBeNull();
    expect(notificaciones.every((n) => !n.leida)).toBe(true);
  });

  it('distingue registros de varios MF y comunica su clave sin cambiar la lectura', async () => {
    fixture.componentRef.setInput('notificaciones', notificaciones);
    const claves: string[] = [];
    fixture.componentInstance.seleccionarNotificacion.subscribe((clave) => claves.push(clave));
    await abrir();
    const items = fixture.nativeElement.querySelectorAll('app-item-notificacion button');
    expect(items.length).toBe(2);
    items[1].click();
    expect(claves).toEqual(['datos:mismo-id']);
    expect(notificaciones[1]?.leida).toBe(false);
  });

  it('Escape cierra solo la bandeja abierta y devuelve el foco a la campana', async () => {
    const campana = agregarControl('campana-notificaciones');
    fixture.componentRef.setInput('notificaciones', notificaciones);
    let cierres = 0;
    fixture.componentInstance.cerrarSolicitado.subscribe(() => cierres++);
    await abrir();
    const item: HTMLButtonElement = fixture.nativeElement.querySelector('app-item-notificacion button');
    item.focus();
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    item.dispatchEvent(escape);
    expect(cierres).toBe(1);
    expect(escape.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(campana);

    fixture.componentRef.setInput('abierta', false);
    fixture.detectChanges();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(cierres).toBe(1);
  });

  it('ignora pulsaciones internas y de la campana y cierra afuera sin quitar el foco al destino', async () => {
    const campana = agregarControl('campana-notificaciones');
    const icono = document.createElement('span');
    campana.appendChild(icono);
    const externo = agregarControl('otro-control');
    let cierres = 0;
    fixture.componentInstance.cerrarSolicitado.subscribe(() => cierres++);
    await abrir();
    fixture.nativeElement.querySelector('#panel-notificaciones').dispatchEvent(new Event('pointerdown', { bubbles: true }));
    icono.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(cierres).toBe(0);

    externo.focus();
    externo.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(cierres).toBe(1);
    expect(document.activeElement).toBe(externo);
  });

  it('expone un reintento compacto de error sin ejecutar transportes', async () => {
    fixture.componentRef.setInput('error', 'La conexión no está disponible.');
    let reintentos = 0;
    fixture.componentInstance.reintentarSolicitado.subscribe(() => reintentos++);
    await abrir();
    const boton = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find(
      (elemento) => elemento.textContent?.trim() === 'Reintentar',
    );
    expect(boton).toBeDefined();
    boton!.click();
    expect(reintentos).toBe(1);
  });
});
