import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NavigationEnd, Router } from '@angular/router';
import { TemaShell } from '@inter/mf-contrato';
import { Subject } from 'rxjs';

import { EstadoActivacionMf } from '../../../../core/microfrontends/ciclo-de-vida/enums/estado-activacion-mf.enum';
import { OrquestadorMfService } from '../../../../core/microfrontends/ciclo-de-vida/services/orquestador-mf.service';
import { TemaShellService } from '../../../../core/tema/services/tema-shell.service';
import { MF_ACCESO } from '../../constants/mf-acceso.constants';
import { AccesoPageComponent } from './acceso-page.component';

describe('AccesoPageComponent', () => {
  const tema = signal(TemaShell.Claro);
  const estado = signal(EstadoActivacionMf.Inactivo);
  const sincronizar = jasmine.createSpy('sincronizar').and.resolveTo(undefined);
  const cerrar = jasmine.createSpy('cerrar').and.resolveTo(undefined);
  let eventos: Subject<NavigationEnd>;
  let router: { url: string; events: Subject<NavigationEnd> };

  beforeEach(() => {
    tema.set(TemaShell.Claro);
    estado.set(EstadoActivacionMf.Inactivo);
    sincronizar.calls.reset();
    cerrar.calls.reset();
    eventos = new Subject();
    router = { url: '/ingresar', events: eventos };
    TestBed.configureTestingModule({
      imports: [AccesoPageComponent],
      providers: [
        { provide: Router, useValue: router },
        { provide: TemaShellService, useValue: { tema } },
        { provide: OrquestadorMfService, useValue: { estado, sincronizar, cerrar } },
      ],
    });
  });

  it('entrega la definición pública y deja la carga visual en manos del Shell', async () => {
    const fixture = TestBed.createComponent(AccesoPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(MF_ACCESO.id).toBe('conecta-portal-datos-login');
    expect(sincronizar).toHaveBeenCalledWith(MF_ACCESO, '/ingresar', fixture.nativeElement.querySelector('.anfitrion'), TemaShell.Claro);
    expect(fixture.nativeElement.querySelector('[role="status"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('h1')).toBeNull();
  });

  it('actualiza URL y tema en el mismo anfitrión sin depender del estado interno del orquestador', async () => {
    const fixture = TestBed.createComponent(AccesoPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const contenedor = fixture.nativeElement.querySelector('.anfitrion');
    estado.set(EstadoActivacionMf.Activo);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(sincronizar).toHaveBeenCalledTimes(1);
    router.url = '/ingresar?origen=portal';
    eventos.next(new NavigationEnd(1, router.url, router.url));
    tema.set(TemaShell.Oscuro);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(sincronizar.calls.mostRecent().args).toEqual([MF_ACCESO, router.url, contenedor, TemaShell.Oscuro]);
    expect(contenedor.hasAttribute('inert')).toBe(false);
  });

  it('permite reintentar un fallo de activación', async () => {
    const fixture = TestBed.createComponent(AccesoPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    estado.set(EstadoActivacionMf.Error);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('h2').textContent).toContain('No pudimos abrir el ingreso');
    (fixture.nativeElement.querySelector('button') as HTMLButtonElement).click();
    expect(sincronizar).toHaveBeenCalledTimes(2);
  });

  it('cierra su contenedor al salir de la ruta pública', async () => {
    const fixture = TestBed.createComponent(AccesoPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const contenedor = fixture.nativeElement.querySelector('.anfitrion');
    fixture.destroy();
    expect(cerrar).toHaveBeenCalledWith(contenedor);
  });
});
