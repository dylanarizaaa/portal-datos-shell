import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, NavigationEnd, Router, convertToParamMap } from '@angular/router';
import { TemaShell } from '@inter/mf-contrato';
import { BehaviorSubject, Subject } from 'rxjs';

import { CatalogoMfService } from '../../../../core/microfrontends/catalogo/services/catalogo-mf.service';
import { CargadorRemotoService } from '../../../../core/microfrontends/federacion/services/cargador-remoto.service';
import { EstadoActivacionMf } from '../../../../core/microfrontends/ciclo-de-vida/enums/estado-activacion-mf.enum';
import { OrquestadorMfService } from '../../../../core/microfrontends/ciclo-de-vida/services/orquestador-mf.service';
import type { DefinicionMf } from '../../../../core/microfrontends/models/definicion-mf.model';
import { TemaShellService } from '../../../../core/tema/services/tema-shell.service';
import { NavegacionShellService } from '../../../../core/navegacion/services/navegacion-shell.service';
import { MicrofrontendPageComponent } from './microfrontend-page.component';

describe('MicrofrontendPageComponent', () => {
  let listo: ReturnType<typeof signal<boolean>>;
  let error: ReturnType<typeof signal<boolean>>;
  let cargando: ReturnType<typeof signal<boolean>>;
  let definicion: ReturnType<typeof signal<DefinicionMf | undefined>>;
  let refrescar: jasmine.Spy<CatalogoMfService['refrescar']>;
  let tema: ReturnType<typeof signal<TemaShell>>;
  let estado: ReturnType<typeof signal<EstadoActivacionMf>>;
  let parametros: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let eventos: Subject<NavigationEnd>;
  let router: {
    url: string;
    events: Subject<NavigationEnd>;
    navigateByUrl: jasmine.Spy;
  };
  let sincronizar: jasmine.Spy;
  let cerrar: jasmine.Spy;

  beforeEach(() => {
    listo = signal(true);
    error = signal(false);
    cargando = signal(false);
    definicion = signal<DefinicionMf | undefined>({
      id: 'planeacion',
      etiqueta: 'Planeación de prueba',
      activo: true,
      rutaBase: '/aplicaciones/planeacion',
      url: 'https://mf.test/remoteEntry.json',
    });
    refrescar = jasmine.createSpy<CatalogoMfService['refrescar']>('refrescar').and.resolveTo(undefined);
    tema = signal(TemaShell.Claro);
    estado = signal(EstadoActivacionMf.Inactivo);
    parametros = new BehaviorSubject(convertToParamMap({ mfId: 'planeacion' }));
    eventos = new Subject<NavigationEnd>();
    router = {
      url: '/aplicaciones/planeacion',
      events: eventos,
      navigateByUrl: jasmine.createSpy('navigateByUrl').and.resolveTo(true),
    };
    sincronizar = jasmine.createSpy('sincronizar').and.resolveTo(undefined);
    cerrar = jasmine.createSpy('cerrar').and.resolveTo(undefined);
    TestBed.configureTestingModule({
      imports: [MicrofrontendPageComponent],
      providers: [
        { provide: Router, useValue: router },
        {
          provide: ActivatedRoute,
          useValue: {
            parent: {
              paramMap: parametros.asObservable(),
              snapshot: { paramMap: parametros.value },
            },
          },
        },
        {
          provide: CatalogoMfService,
          useValue: {
            listo,
            error,
            cargando,
            refrescar,
            obtenerMf: (id: string) => (id === definicion()?.id ? definicion() : undefined),
          } satisfies Pick<CatalogoMfService, 'listo' | 'error' | 'cargando' | 'refrescar' | 'obtenerMf'>,
        },
        { provide: TemaShellService, useValue: { tema } },
        {
          provide: OrquestadorMfService,
          useValue: { estado, sincronizar, cerrar },
        },
      ],
    });
  });

  it('espera un catálogo válido y un contenedor renderizado antes de sincronizar', async () => {
    listo.set(false);
    const fixture = TestBed.createComponent(MicrofrontendPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(sincronizar.calls.mostRecent().args).toEqual([undefined, router.url, jasmine.any(HTMLElement), TemaShell.Claro]);
    expect(TestBed.inject(Title).getTitle()).toBe('Aplicación no disponible · DATOS');
    sincronizar.calls.reset();
    listo.set(true);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(sincronizar).toHaveBeenCalledTimes(1);
    expect(TestBed.inject(Title).getTitle()).toBe('Planeación de prueba · DATOS');
    expect(sincronizar.calls.mostRecent().args).toEqual([
      jasmine.objectContaining({ id: 'planeacion', rutaBase: '/aplicaciones/planeacion' }),
      '/aplicaciones/planeacion',
      fixture.nativeElement.querySelector('.anfitrion'),
      TemaShell.Claro,
    ]);
  });

  it('entrega cambios de URL y tema conservando el mismo contenedor', async () => {
    const fixture = TestBed.createComponent(MicrofrontendPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const contenedor = fixture.nativeElement.querySelector('.anfitrion');
    router.url = '/aplicaciones/planeacion/bandeja?estado=pendiente#resumen';
    eventos.next(new NavigationEnd(1, router.url, router.url));
    tema.set(TemaShell.Oscuro);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(sincronizar.calls.mostRecent().args).toEqual([
      jasmine.objectContaining({ id: 'planeacion' }),
      router.url,
      contenedor,
      TemaShell.Oscuro,
    ]);
    expect(cerrar).not.toHaveBeenCalled();
  });

  it('solicita cerrar el contenedor que pertenecía a la pantalla al destruirse', async () => {
    const fixture = TestBed.createComponent(MicrofrontendPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const contenedor = fixture.nativeElement.querySelector('.anfitrion');
    fixture.destroy();
    expect(cerrar).toHaveBeenCalledWith(contenedor);
  });

  it('ofrece reintento para un fallo de activación', async () => {
    const fixture = TestBed.createComponent(MicrofrontendPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    estado.set(EstadoActivacionMf.Error);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-estado-contenido h2').textContent).toBe('No pudimos abrir Planeación de prueba');
    sincronizar.calls.reset();
    (fixture.nativeElement.querySelector('app-estado-contenido button') as HTMLButtonElement).click();
    expect(sincronizar).toHaveBeenCalledTimes(1);
  });

  it('permite volver al inicio desde una aplicación no disponible', async () => {
    const fixture = TestBed.createComponent(MicrofrontendPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    estado.set(EstadoActivacionMf.NoDisponible);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('app-estado-contenido button') as HTMLButtonElement).click();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/');
  });

  it('entrega al orquestador una retirada, desactivación o URL modificada sin navegar', async () => {
    const fixture = TestBed.createComponent(MicrofrontendPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const original = definicion()!;
    definicion.set({ ...original, url: 'https://mf.test/nueva/remoteEntry.json' });
    fixture.detectChanges();
    await fixture.whenStable();
    expect(sincronizar.calls.mostRecent().args).toEqual([
      jasmine.objectContaining({ url: 'https://mf.test/nueva/remoteEntry.json' }),
      router.url,
      jasmine.any(HTMLElement),
      TemaShell.Claro,
    ]);
    definicion.set({ ...original, activo: false });
    fixture.detectChanges();
    await fixture.whenStable();
    expect(sincronizar.calls.mostRecent().args).toEqual([
      jasmine.objectContaining({ activo: false }),
      router.url,
      jasmine.any(HTMLElement),
      TemaShell.Claro,
    ]);
    definicion.set(undefined);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(sincronizar.calls.mostRecent().args).toEqual([undefined, router.url, jasmine.any(HTMLElement), TemaShell.Claro]);
  });

  it('espera el refresco sin cerrar una instancia válida y revoca si termina en error', async () => {
    const fixture = TestBed.createComponent(MicrofrontendPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    estado.set(EstadoActivacionMf.Activo);
    sincronizar.calls.reset();
    cargando.set(true);
    fixture.detectChanges();
    expect(sincronizar).not.toHaveBeenCalled();
    fixture.componentInstance.reintentar();
    expect(sincronizar).not.toHaveBeenCalled();
    cargando.set(false);
    error.set(true);
    listo.set(false);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(sincronizar.calls.mostRecent().args).toEqual([undefined, router.url, jasmine.any(HTMLElement), TemaShell.Claro]);
    expect(fixture.nativeElement.querySelector('.anfitrion').getAttribute('aria-hidden')).toBe('true');
    expect(fixture.nativeElement.querySelector('app-estado-contenido h2').textContent).toBe('No pudimos cargar las aplicaciones');
    (fixture.nativeElement.querySelector('app-estado-contenido button') as HTMLButtonElement).click();
    expect(refrescar).toHaveBeenCalledTimes(1);
  });

  it('una limpieza del catálogo revoca incluso si una nueva lectura ya comenzó', async () => {
    const fixture = TestBed.createComponent(MicrofrontendPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    sincronizar.calls.reset();
    listo.set(false);
    cargando.set(true);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(sincronizar.calls.mostRecent().args).toEqual([undefined, router.url, jasmine.any(HTMLElement), TemaShell.Claro]);
  });

  it('al completar la carga inicial activa el MF que corresponda a la URL vigente', async () => {
    listo.set(false);
    cargando.set(true);
    const fixture = TestBed.createComponent(MicrofrontendPageComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-estado-contenido')).toBeNull();
    router.url = '/aplicaciones/otra';
    parametros.next(convertToParamMap({ mfId: 'otra' }));
    eventos.next(new NavigationEnd(1, router.url, router.url));
    fixture.detectChanges();
    expect(sincronizar.calls.allArgs().every(([definicion]) => definicion === undefined)).toBe(true);
    definicion.set({ ...definicion()!, id: 'otra', rutaBase: router.url });
    listo.set(true);
    cargando.set(false);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(sincronizar.calls.mostRecent().args).toEqual([
      jasmine.objectContaining({ id: 'otra' }),
      router.url,
      jasmine.any(HTMLElement),
      TemaShell.Claro,
    ]);
    expect(refrescar).not.toHaveBeenCalled();
  });

  it('no activa un host destruido cuando termina la carga inicial del Shell', async () => {
    listo.set(false);
    const fixture = TestBed.createComponent(MicrofrontendPageComponent);
    fixture.detectChanges();
    fixture.destroy();
    sincronizar.calls.reset();
    listo.set(true);
    await Promise.resolve();
    expect(sincronizar).not.toHaveBeenCalled();
    expect(cerrar).toHaveBeenCalledTimes(1);
  });
});

describe('MicrofrontendPageComponent con el orquestador real', () => {
  const original: DefinicionMf = {
    id: 'planeacion',
    etiqueta: 'Planeación',
    activo: true,
    rutaBase: '/aplicaciones/planeacion',
    url: 'https://mf.test/remoteEntry.json',
  };
  let definicion: ReturnType<typeof signal<DefinicionMf | undefined>>;
  let listo: ReturnType<typeof signal<boolean>>;
  let error: ReturnType<typeof signal<boolean>>;
  let cargador: jasmine.Spy;
  let montar: jasmine.Spy;
  let desmontar: jasmine.Spy;

  beforeEach(() => {
    definicion = signal<DefinicionMf | undefined>(original);
    listo = signal(true);
    error = signal(false);
    desmontar = jasmine.createSpy('desmontar');
    montar = jasmine
      .createSpy('montar')
      .and.callFake(async () => ({ actualizar: jasmine.createSpy('actualizar').and.callFake(() => undefined), desmontar }));
    cargador = jasmine.createSpy('cargador').and.resolveTo({ montar });
    const paramMap = convertToParamMap({ mfId: original.id });
    TestBed.configureTestingModule({
      imports: [MicrofrontendPageComponent],
      providers: [
        {
          provide: Router,
          useValue: { url: original.rutaBase, events: new Subject<NavigationEnd>(), navigateByUrl: jasmine.createSpy('navigateByUrl') },
        },
        { provide: ActivatedRoute, useValue: { parent: { paramMap: new BehaviorSubject(paramMap), snapshot: { paramMap } } } },
        {
          provide: CatalogoMfService,
          useValue: {
            listo,
            error,
            cargando: signal(false),
            arbol: signal([]),
            obtenerMf: () => definicion(),
          },
        },
        { provide: CargadorRemotoService, useValue: { cargar: cargador } },
        { provide: NavegacionShellService, useValue: { navegarDentro: jasmine.createSpy('navegarDentro') } },
      ],
    });
  });

  it('un catálogo vacío muestra la aplicación no disponible sin descargar ningún remoto', async () => {
    definicion.set(undefined);
    const fixture = TestBed.createComponent(MicrofrontendPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-estado-contenido h2').textContent).toBe('Aplicación no disponible');
    expect(cargador).not.toHaveBeenCalled();
  });

  for (const caso of ['retirada', 'desactivada', 'fallo'] as const) {
    it(`revoca la instancia activa cuando el catálogo termina en ${caso}`, async () => {
      const fixture = TestBed.createComponent(MicrofrontendPageComponent);
      const orquestador = TestBed.inject(OrquestadorMfService);
      const sincronizar = spyOn(orquestador, 'sincronizar').and.callThrough();
      fixture.detectChanges();
      await sincronizar.calls.mostRecent().returnValue;
      expect(orquestador.estado()).toBe(EstadoActivacionMf.Activo);
      if (caso === 'retirada') definicion.set(undefined);
      if (caso === 'desactivada') definicion.set({ ...original, activo: false });
      if (caso === 'fallo') {
        listo.set(false);
        error.set(true);
      }
      fixture.detectChanges();
      await sincronizar.calls.mostRecent().returnValue;
      await fixture.whenStable();
      expect(desmontar).toHaveBeenCalledTimes(1);
      expect(orquestador.estado()).toBe(EstadoActivacionMf.NoDisponible);
      expect(fixture.nativeElement.querySelector('.mf-montaje')).toBeNull();
      expect(cargador).toHaveBeenCalledTimes(1);
    });
  }

  it('conserva el montaje tras un snapshot igual y lo sustituye sólo si cambia la URL', async () => {
    const fixture = TestBed.createComponent(MicrofrontendPageComponent);
    const orquestador = TestBed.inject(OrquestadorMfService);
    const sincronizar = spyOn(orquestador, 'sincronizar').and.callThrough();
    fixture.detectChanges();
    await sincronizar.calls.mostRecent().returnValue;
    expect(orquestador.estado()).toBe(EstadoActivacionMf.Activo);
    definicion.set({ ...original });
    fixture.detectChanges();
    await sincronizar.calls.mostRecent().returnValue;
    expect(montar).toHaveBeenCalledTimes(1);
    expect(desmontar).not.toHaveBeenCalled();
    definicion.set({ ...original, url: 'https://mf.test/otra/remoteEntry.json' });
    fixture.detectChanges();
    await sincronizar.calls.mostRecent().returnValue;
    expect(montar).toHaveBeenCalledTimes(2);
    expect(desmontar).toHaveBeenCalledTimes(1);
    expect(cargador.calls.mostRecent().args).toEqual([jasmine.objectContaining({ url: 'https://mf.test/otra/remoteEntry.json' })]);
  });

  it('una descarga que termina después de retirarse la definición no monta el remoto', async () => {
    let entregar!: (modulo: { montar: typeof montar }) => void;
    const descarga = new Promise<{ montar: typeof montar }>((resolve) => (entregar = resolve));
    cargador.and.returnValue(descarga);
    const fixture = TestBed.createComponent(MicrofrontendPageComponent);
    fixture.detectChanges();
    expect(cargador).toHaveBeenCalledTimes(1);
    definicion.set(undefined);
    fixture.detectChanges();
    entregar({ montar });
    await fixture.whenStable();
    expect(TestBed.inject(OrquestadorMfService).estado()).toBe(EstadoActivacionMf.NoDisponible);
    expect(montar).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('.mf-montaje')).toBeNull();
  });
});
