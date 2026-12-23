import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TemaShell } from '@inter/mf-contrato';

import { routes } from './app.routes';
import { EstadoSesion } from './core/autenticacion/enums/estado-sesion.enum';
import { SesionShellService } from './core/autenticacion/services/sesion-shell.service';
import { CatalogoMfService } from './core/microfrontends/catalogo/services/catalogo-mf.service';
import { EstadoActivacionMf } from './core/microfrontends/ciclo-de-vida/enums/estado-activacion-mf.enum';
import { OrquestadorMfService } from './core/microfrontends/ciclo-de-vida/services/orquestador-mf.service';
import { TemaShellService } from './core/tema/services/tema-shell.service';
import { MicrofrontendPageComponent } from './features/microfrontend/pages/microfrontend-page/microfrontend-page.component';

describe('rutas de sesión', () => {
  let router: Router;
  let verificar: jasmine.Spy<SesionShellService['verificar']>;

  beforeEach(() => {
    verificar = jasmine.createSpy('verificar');
    const ingreso = routes.find((ruta) => ruta.path === 'ingresar')!;
    const portal = routes.find((ruta) => ruta.path === '')!;
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'ingresar', canActivate: ingreso.canActivate, children: [] },
          { path: 'inicio', canActivate: portal.canActivate, children: [] },
          { path: 'sesion-no-disponible', children: [] },
        ]),
        { provide: SesionShellService, useValue: { verificar } },
      ],
    });
    router = TestBed.inject(Router);
  });

  it('redirige una sesión activa de Ingresar a Inicio', async () => {
    verificar.and.resolveTo(EstadoSesion.Activa);
    await router.navigateByUrl('/ingresar');
    expect(router.url).toBe('/inicio');
  });

  it('un 401 del área privada abre Ingresar sin repetir la verificación', async () => {
    verificar.and.resolveTo(EstadoSesion.SinSesion);
    await router.navigateByUrl('/inicio');
    expect(router.url).toBe('/ingresar');
    expect(verificar).toHaveBeenCalledTimes(1);
  });

  it('permite el ingreso público aunque el servicio de sesión falle', async () => {
    verificar.and.resolveTo(EstadoSesion.Error);
    await router.navigateByUrl('/ingresar');
    expect(router.url).toBe('/ingresar');
    expect(verificar).toHaveBeenCalledTimes(1);
  });
});

describe('rutas de aplicaciones', () => {
  let cargar: jasmine.Spy;
  let refrescar: jasmine.Spy;
  let sincronizar: jasmine.Spy;
  let listo: ReturnType<typeof signal<boolean>>;
  let cargando: ReturnType<typeof signal<boolean>>;

  beforeEach(() => {
    listo = signal(true);
    cargando = signal(false);
    cargar = jasmine.createSpy('cargar').and.resolveTo(undefined);
    refrescar = jasmine.createSpy('refrescar').and.resolveTo(undefined);
    sincronizar = jasmine.createSpy('sincronizar').and.resolveTo(undefined);
    const rutaAplicaciones = routes.find((ruta) => ruta.path === '')!.children!.find((ruta) => ruta.path === 'aplicaciones/:mfId')!;
    TestBed.configureTestingModule({
      providers: [
        provideRouter([rutaAplicaciones]),
        {
          provide: CatalogoMfService,
          useValue: {
            listo,
            error: signal(false),
            cargando,
            cargar,
            refrescar,
            obtenerMf: (id: string) => ({ id, etiqueta: id, activo: true, rutaBase: '/aplicaciones/' + id, url: 'https://mf.test/' + id }),
          },
        },
        {
          provide: OrquestadorMfService,
          useValue: {
            estado: signal(EstadoActivacionMf.Inactivo),
            sincronizar,
            cerrar: jasmine.createSpy('cerrar').and.resolveTo(undefined),
          },
        },
        { provide: TemaShellService, useValue: { tema: signal(TemaShell.Claro) } },
      ],
    });
  });

  it('espera el catálogo sin mostrar otro indicador antes de activar el remoto de una URL directa', async () => {
    listo.set(false);
    cargando.set(true);
    let completarCarga!: () => void;
    const inicioCarga = new Promise<void>((avisarInicio) => {
      cargar.and.callFake(
        () =>
          new Promise<void>((resolver) => {
            completarCarga = () => {
              listo.set(true);
              cargando.set(false);
              resolver();
            };
            avisarInicio();
          }),
      );
    });
    const harness = await RouterTestingHarness.create();
    const navegacion = harness.navigateByUrl('/aplicaciones/planeacion/bandeja', MicrofrontendPageComponent);
    await inicioCarga;
    expect(cargar).toHaveBeenCalledTimes(1);
    expect(harness.routeNativeElement).toBeNull();
    expect(sincronizar).not.toHaveBeenCalled();
    completarCarga();
    await navegacion;
    harness.detectChanges();
    expect(sincronizar.calls.mostRecent().args).toEqual([
      jasmine.objectContaining({ id: 'planeacion' }),
      '/aplicaciones/planeacion/bandeja',
      jasmine.any(HTMLElement),
      TemaShell.Claro,
    ]);
    expect(refrescar).not.toHaveBeenCalled();
  });

  it('usa el catálogo cargado al cambiar aplicación y conserva el host en sus rutas internas', async () => {
    const harness = await RouterTestingHarness.create();
    const host = await harness.navigateByUrl('/aplicaciones/planeacion', MicrofrontendPageComponent);
    const interno = await harness.navigateByUrl('/aplicaciones/planeacion/bandeja?estado=1#resumen', MicrofrontendPageComponent);
    expect(interno).toBe(host);
    await harness.navigateByUrl('/aplicaciones/otra', MicrofrontendPageComponent);
    harness.detectChanges();
    expect(sincronizar.calls.mostRecent().args).toEqual([
      jasmine.objectContaining({ id: 'otra' }),
      '/aplicaciones/otra',
      jasmine.any(HTMLElement),
      TemaShell.Claro,
    ]);
    expect(cargar).not.toHaveBeenCalled();
    expect(refrescar).not.toHaveBeenCalled();
  });
});
