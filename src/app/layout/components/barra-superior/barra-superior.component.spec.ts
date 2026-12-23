import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { BarraSuperiorComponent } from './barra-superior.component';
import type { PerfilSesion } from '../../../core/autenticacion/models/sesion-shell.model';

/** Reproduce el selector que utiliza la barra para proyectar la bandeja de notificaciones. */
@Component({ selector: 'app-bandeja-notificaciones', template: 'Contenido proyectado' })
class BandejaProyectadaComponent {}

/** Monta la barra y su contenido proyectado para verificar la interacción entre la campana y el perfil. */
@Component({
  imports: [BarraSuperiorComponent, BandejaProyectadaComponent],
  template: `
    <app-barra-superior>
      <app-bandeja-notificaciones />
    </app-barra-superior>
  `,
})
class BarraConBandejaComponent {}

describe('BarraSuperiorComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({ imports: [BarraSuperiorComponent] }));

  it('solicita cerrar notificaciones al abrir perfil y cede ante la navegación móvil', () => {
    const fixture = TestBed.createComponent(BarraSuperiorComponent);
    fixture.componentRef.setInput('bandejaAbierta', true);
    const cerrar = jasmine.createSpy('cerrar');
    fixture.componentInstance.cerrarNotificacionesSolicitado.subscribe(cerrar);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.boton-perfil') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(cerrar).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.querySelector('#informacion-perfil')).not.toBeNull();
    fixture.componentRef.setInput('menuMovilAbierto', true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#informacion-perfil')).toBeNull();
  });

  it('permite cerrar desde la cuenta aunque el perfil todavía no esté disponible', () => {
    const fixture = TestBed.createComponent(BarraSuperiorComponent);
    const cerrar = jasmine.createSpy('cerrar');
    fixture.componentInstance.cerrarSesionSolicitado.subscribe(cerrar);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.boton-perfil') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.nombre-corto').textContent).toBe('Mi cuenta');
    expect(fixture.nativeElement.textContent).toContain('Tu cuenta');
    expect(fixture.nativeElement.textContent).toContain('Los datos de tu perfil no están disponibles.');
    const boton = fixture.nativeElement.querySelector('.cerrar-sesion') as HTMLButtonElement;
    expect(boton.disabled).toBe(false);
    boton.click();
    expect(cerrar).toHaveBeenCalledTimes(1);
  });

  it('deriva el avatar del nombre recibido y permite cerrar con Escape devolviendo el foco', () => {
    const fixture = TestBed.createComponent(BarraSuperiorComponent);
    fixture.componentRef.setInput('perfil', { id: 'ana', nombre: 'Ana Pérez', correo: null } satisfies PerfilSesion);
    fixture.detectChanges();
    const boton = fixture.nativeElement.querySelector('[aria-label="Abrir menú de perfil"]') as HTMLButtonElement;
    expect(boton.querySelector('.avatar')?.textContent).toBe('AP');
    expect(boton.querySelector('.nombre-corto')?.textContent).toBe('Ana');
    boton.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Correo no disponible');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#informacion-perfil')).toBeNull();
    expect(document.activeElement).toBe(boton);
  });

  it('conserva el correo si el BFF no devuelve un nombre', () => {
    const fixture = TestBed.createComponent(BarraSuperiorComponent);
    fixture.componentRef.setInput('perfil', { id: 'ana', nombre: null, correo: 'ana@empresa.test' } satisfies PerfilSesion);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.boton-perfil') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.nombre-corto').textContent).toBe('Mi cuenta');
    expect(fixture.nativeElement.querySelector('.detalle-perfil').textContent.trim()).toBe('ana@empresa.test');
  });

  it('presenta el perfil y comunica el cierre al propietario de la navegación', () => {
    const fixture = TestBed.createComponent(BarraSuperiorComponent);
    const perfil: PerfilSesion = { id: 'ana', nombre: 'Ana Pérez', correo: 'ana@empresa.test' };
    fixture.componentRef.setInput('perfil', perfil);

    const solicitudes = jasmine.createSpy('solicitudes');
    fixture.componentInstance.cerrarSesionSolicitado.subscribe(() => {
      solicitudes();
      fixture.componentInstance.cerrarPerfil();
    });
    fixture.detectChanges();
    const abrir: HTMLButtonElement = fixture.nativeElement.querySelector('.boton-perfil');
    abrir.click();
    fixture.detectChanges();
    const panel: HTMLElement = fixture.nativeElement.querySelector('#informacion-perfil');
    expect(panel.textContent).toContain('Ana Pérez');
    expect(panel.textContent).toContain('ana@empresa.test');
    expect(panel.textContent).not.toContain('Sin sesión');
    const cerrar: HTMLButtonElement = panel.querySelector('.cerrar-sesion')!;
    expect(cerrar.disabled).toBe(false);

    cerrar.click();
    cerrar.click();
    fixture.detectChanges();
    expect(solicitudes).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.querySelector('#informacion-perfil')).toBeNull();
  });

  it('cierra el perfil antes de comunicar la apertura de notificaciones', () => {
    const fixture = TestBed.createComponent(BarraSuperiorComponent);
    const abrir = jasmine.createSpy('abrir');
    fixture.componentInstance.abrirNotificacionesSolicitado.subscribe(abrir);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('[aria-label="Abrir menú de perfil"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('app-campana-notificaciones button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(abrir).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.querySelector('#informacion-perfil')).toBeNull();
  });

  it('cierra el perfil cuando un MF solicita abrir la bandeja', () => {
    const fixture = TestBed.createComponent(BarraSuperiorComponent);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.boton-perfil') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#informacion-perfil')).not.toBeNull();
    fixture.componentRef.setInput('bandejaAbierta', true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#informacion-perfil')).toBeNull();
  });

  it('descarta el perfil al interactuar fuera de su región', () => {
    const fixture = TestBed.createComponent(BarraSuperiorComponent);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('[aria-label="Abrir menú de perfil"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    document.body.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#informacion-perfil')).toBeNull();
  });

  it('proyecta la bandeja junto a la campana en el grupo de notificaciones y cuenta', () => {
    const fixture = TestBed.createComponent(BarraConBandejaComponent);
    fixture.detectChanges();
    const grupo = fixture.nativeElement.querySelector('[role="group"][aria-label="Notificaciones y cuenta"]') as HTMLElement;
    const bandeja = grupo.querySelector('app-campana-notificaciones + app-bandeja-notificaciones');
    expect(bandeja?.textContent).toBe('Contenido proyectado');
  });
});
