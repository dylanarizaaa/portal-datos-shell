import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NavigationEnd, Router, provideRouter } from '@angular/router';
import { EstadoNavegacion, NivelNotificacion, ResultadoModal, TemaShell, TipoModal, type SolicitudModal } from '@inter/mf-contrato';
import { Subject } from 'rxjs';

import { AppComponent } from '../../app.component';
import { CargaShellService } from '../../core/carga/services/carga-shell.service';
import { CierreSesionService } from '../../core/autenticacion/services/cierre-sesion.service';
import { SesionShellService } from '../../core/autenticacion/services/sesion-shell.service';
import { MenuShellService } from '../../core/menu/services/menu-shell.service';
import { CatalogoMfService } from '../../core/microfrontends/catalogo/services/catalogo-mf.service';
import type { ModalPendiente } from '../../core/modales/models/modal-pendiente.model';
import { ModalesShellService } from '../../core/modales/services/modales-shell.service';
import { NavegacionShellService } from '../../core/navegacion/services/navegacion-shell.service';
import type { NotificacionPortal } from '../../core/notificaciones/models/notificacion-portal.model';
import { NotificacionesShellService } from '../../core/notificaciones/services/notificaciones-shell.service';
import { TemaShellService } from '../../core/tema/services/tema-shell.service';
import { PreferenciaPortal } from '../../shared/utils/preferencias-portal.util';
import { ShellLayoutComponent } from './shell-layout.component';

describe('ShellLayoutComponent', () => {
  const solicitud: SolicitudModal = {
    tipo: TipoModal.Confirmacion,
    titulo: 'Confirmar',
    texto: '¿Continuar?',
  };
  let activo: ReturnType<typeof signal<ModalPendiente | null>>;
  let abierta: ReturnType<typeof signal<boolean>>;
  let registros: ReturnType<typeof signal<readonly NotificacionPortal[]>>;
  let cargaActiva: ReturnType<typeof signal<boolean>>;
  let cargandoCatalogo: ReturnType<typeof signal<boolean>>;
  let cargar: jasmine.Spy;
  let refrescar: jasmine.Spy;
  let resolver: jasmine.Spy;
  let navegar: jasmine.Spy;
  let marcarLeida: jasmine.Spy;
  let cerrarBandeja: jasmine.Spy;
  let solicitarCierre: jasmine.Spy;

  beforeEach(() => {
    solicitarCierre = jasmine.createSpy('solicitarCierre');
    activo = signal(null);
    abierta = signal(false);
    registros = signal<readonly NotificacionPortal[]>([]);
    cargaActiva = signal(false);
    cargandoCatalogo = signal(false);
    cargar = jasmine.createSpy('cargar').and.resolveTo(undefined);
    refrescar = jasmine.createSpy('refrescar').and.resolveTo(undefined);
    resolver = jasmine.createSpy('resolver').and.returnValue(true);
    navegar = jasmine.createSpy('navegar').and.resolveTo({ estado: EstadoNavegacion.Completada, rutaFinal: '/' });
    marcarLeida = jasmine
      .createSpy('marcarLeida')
      .and.callFake((clave: string) => registros().find((registro) => registro.clave === clave));
    cerrarBandeja = jasmine.createSpy('cerrarBandeja').and.callFake(() => abierta.set(false));
    TestBed.configureTestingModule({
      imports: [ShellLayoutComponent],
      providers: [
        provideRouter([{ path: '', component: ShellLayoutComponent }]),
        {
          provide: CierreSesionService,
          useValue: { cerrar: solicitarCierre },
        },
        { provide: SesionShellService, useValue: { perfil: signal(null) } },
        {
          provide: CatalogoMfService,
          useValue: {
            cargar,
            refrescar,
            cargando: cargandoCatalogo,
            error: signal(false),
            listo: signal(false),
          },
        },
        { provide: MenuShellService, useValue: { menu: signal([]) } },
        { provide: ModalesShellService, useValue: { activo, resolver } },
        { provide: CargaShellService, useValue: { activa: cargaActiva } },
        {
          provide: TemaShellService,
          useValue: { tema: signal(TemaShell.Claro), alternar: jasmine.createSpy('alternar') },
        },
        { provide: NavegacionShellService, useValue: { navegarAMf: navegar } },
        {
          provide: NotificacionesShellService,
          useValue: {
            registros,
            abierta,
            contador: signal(0),
            abrir: jasmine.createSpy('abrir').and.callFake(() => abierta.set(true)),
            cerrar: cerrarBandeja,
            marcarLeida,
          },
        },
      ],
    });
  });

  it('recupera la preferencia de escritorio y la conserva al abrir y cerrar el menú móvil', () => {
    localStorage.setItem(PreferenciaPortal.SidebarColapsado, 'true');
    try {
      const layout = TestBed.createComponent(ShellLayoutComponent).componentInstance;
      expect(layout.sidebarColapsado()).toBeTrue();
      layout.alternarMenuMovil();
      layout.alternarSidebar();
      expect(layout.menuMovilAbierto()).toBeFalse();
      expect(layout.sidebarColapsado()).toBeTrue();
      expect(localStorage.getItem(PreferenciaPortal.SidebarColapsado)).toBe('true');
      layout.alternarSidebar();
      expect(localStorage.getItem(PreferenciaPortal.SidebarColapsado)).toBe('false');
    } finally {
      localStorage.removeItem(PreferenciaPortal.SidebarColapsado);
    }
  });

  /** Navega desde la raíz de Angular para probar el indicador global junto al layout y sus diálogos. */
  async function abrirPortalConIndicadorGlobal() {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/');
    fixture.detectChanges();
    return fixture;
  }

  it('inicia una sola carga desde su composición persistente', async () => {
    const fixture = TestBed.createComponent(ShellLayoutComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(cargar).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.querySelector('app-sidebar')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('app-barra-superior input')).toBeNull();
  });

  it('conserva el catálogo al recuperar el foco de la ventana', async () => {
    const fixture = TestBed.createComponent(ShellLayoutComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    window.dispatchEvent(new Event('focus'));
    await fixture.whenStable();
    expect(refrescar).not.toHaveBeenCalled();
    expect(cargar).toHaveBeenCalledTimes(1);
  });

  it('refresca solamente al regresar de un MF a Inicio', async () => {
    const router = TestBed.inject(Router);
    const eventos = new Subject<NavigationEnd>();
    spyOnProperty(router, 'events', 'get').and.returnValue(eventos.asObservable());
    const fixture = TestBed.createComponent(ShellLayoutComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const rutas = [
      ['/', 0],
      ['/catalogo/procesos', 0],
      ['/catalogo/proyectos', 0],
      ['/aplicaciones/planeacion', 0],
      ['/aplicaciones/planeacion/listado', 0],
      ['/inicio?origen=menu', 1],
      ['/catalogo/proyectos', 1],
      ['/aplicaciones/planeacion', 1],
      ['/catalogo/proyectos', 1],
      ['/aplicaciones/planeacion', 1],
      ['/', 2],
    ] as const;
    for (const [indice, [ruta, consultas]] of rutas.entries()) {
      eventos.next(new NavigationEnd(indice + 1, ruta, ruta));
      expect(refrescar).toHaveBeenCalledTimes(consultas);
    }
  });

  it('mantiene identidad de cada modal y un evento anterior no resuelve la siguiente solicitud', async () => {
    const fixture = TestBed.createComponent(ShellLayoutComponent);
    activo.set({ id: 1, propietarioId: 'mf-1', solicitud });
    fixture.detectChanges();
    await fixture.whenStable();
    const botonAnterior = fixture.nativeElement.querySelector('app-modal .principal') as HTMLButtonElement;
    activo.set({ id: 2, propietarioId: 'mf-2', solicitud });
    fixture.detectChanges();
    await fixture.whenStable();
    botonAnterior.click();
    expect(resolver).not.toHaveBeenCalled();
    (fixture.nativeElement.querySelector('app-modal .principal') as HTMLButtonElement).click();
    expect(resolver).toHaveBeenCalledWith(2, ResultadoModal.Confirmado);
  });

  it('suspende el desplegable durante un modal y devuelve la interacción al portal al cerrarlo', async () => {
    const fixture = TestBed.createComponent(ShellLayoutComponent);
    abierta.set(true);
    activo.set({ id: 1, propietarioId: 'mf', solicitud });
    fixture.detectChanges();
    await fixture.whenStable();
    expect(abierta()).toBe(true);
    expect(fixture.nativeElement.querySelector('app-bandeja-notificaciones [role="region"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('.estructura').hasAttribute('inert')).toBe(true);
    activo.set(null);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('app-bandeja-notificaciones [role="region"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.estructura').hasAttribute('inert')).toBe(false);
  });

  it('bloquea el portal mientras el catálogo está pendiente y libera la interacción al terminar', async () => {
    const fixture = await abrirPortalConIndicadorGlobal();
    cargandoCatalogo.set(true);
    cargaActiva.set(true);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.firstElementChild.hasAttribute('inert')).toBe(true);
    expect(fixture.nativeElement.querySelectorAll('app-indicador-carga [role="dialog"]').length).toBe(1);
    expect(fixture.nativeElement.querySelector('app-estado-contenido')).toBeNull();

    cargandoCatalogo.set(false);
    cargaActiva.set(false);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.firstElementChild.hasAttribute('inert')).toBe(false);
    expect(fixture.nativeElement.querySelector('app-indicador-carga [role="dialog"]')).toBeNull();
  });

  it('permite responder una confirmación durante una carga y vuelve al spinner sin cancelar la operación', async () => {
    const fixture = await abrirPortalConIndicadorGlobal();
    cargaActiva.set(true);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('app-indicador-carga [role="dialog"]')).not.toBeNull();

    activo.set({ id: 1, propietarioId: 'mf', solicitud });
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('app-indicador-carga [role="dialog"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('app-modal [role="dialog"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelectorAll('[aria-modal="true"]').length).toBe(1);
    expect(cargaActiva()).toBe(true);

    (fixture.nativeElement.querySelector('app-modal .principal') as HTMLButtonElement).click();
    expect(resolver).toHaveBeenCalledWith(1, ResultadoModal.Confirmado);
    activo.set(null);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('app-indicador-carga [role="dialog"]')).not.toBeNull();
    expect(cargaActiva()).toBe(true);

    cargaActiva.set(false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.estructura').hasAttribute('inert')).toBe(false);
  });

  it('la carga modal suspende el desplegable y conserva la operación pendiente', async () => {
    const fixture = await abrirPortalConIndicadorGlobal();
    abierta.set(true);
    cargaActiva.set(true);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('app-bandeja-notificaciones [role="region"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('app-indicador-carga [role="dialog"]')).not.toBeNull();
    expect(cargaActiva()).toBe(true);
    expect(abierta()).toBe(true);

    cargaActiva.set(false);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('app-bandeja-notificaciones [role="region"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.estructura').hasAttribute('inert')).toBe(false);
  });

  it('alterna la bandeja desde la campana sin bloquear el contenido', async () => {
    const fixture = TestBed.createComponent(ShellLayoutComponent);
    fixture.detectChanges();
    const campana = fixture.nativeElement.querySelector('#campana-notificaciones') as HTMLButtonElement;
    campana.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(abierta()).toBe(true);
    expect(fixture.nativeElement.querySelector('app-barra-superior app-bandeja-notificaciones [role="region"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.estructura').hasAttribute('inert')).toBe(false);
    expect(fixture.nativeElement.querySelector('[aria-modal="true"]')).toBeNull();

    campana.click();
    fixture.detectChanges();
    expect(cerrarBandeja).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.querySelector('app-bandeja-notificaciones [role="region"]')).toBeNull();
  });

  it('delega el cierre en Kong incluso sin perfil y retira las superficies de cuenta', async () => {
    const fixture = TestBed.createComponent(ShellLayoutComponent);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.boton-perfil') as HTMLButtonElement).click();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.cerrar-sesion') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(solicitarCierre).toHaveBeenCalledTimes(1);
    expect(cerrarBandeja).toHaveBeenCalledTimes(1);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#informacion-perfil')).toBeNull();
  });

  it('presenta el error de navegación de salida en la cuenta y permite reintentar', async () => {
    solicitarCierre.and.callFake(() => {
      throw new Error('Navegación rechazada');
    });
    const fixture = TestBed.createComponent(ShellLayoutComponent);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.boton-perfil') as HTMLButtonElement).click();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.cerrar-sesion') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#informacion-perfil')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('app-barra-superior app-estado-contenido')?.textContent).toContain('Intenta nuevamente');
    solicitarCierre.and.stub();
    (fixture.nativeElement.querySelector('.cerrar-sesion') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(solicitarCierre).toHaveBeenCalledTimes(2);
    expect(fixture.nativeElement.querySelector('#informacion-perfil')).toBeNull();
  });

  it('resuelve una notificación mediante su MF de origen y la navegación validada del Shell', () => {
    const registro: NotificacionPortal = {
      clave: 'notificacion-1',
      mfId: 'planeacion',
      leida: false,
      notificacion: {
        id: '1',
        titulo: 'Completado',
        texto: 'Consulta el resultado',
        nivel: NivelNotificacion.Exito,
        rutaInterna: 'historial',
      },
    };
    registros.set([registro]);
    const fixture = TestBed.createComponent(ShellLayoutComponent);
    fixture.componentInstance.seleccionarNotificacion(registro.clave);
    expect(marcarLeida).toHaveBeenCalledWith(registro.clave);
    expect(cerrarBandeja).toHaveBeenCalledTimes(1);
    expect(navegar).toHaveBeenCalledWith('planeacion', 'historial');
  });

  it('bloquea el contenido durante la navegación móvil y lo libera al cambiar el tamaño de ventana', async () => {
    const fixture = TestBed.createComponent(ShellLayoutComponent);
    fixture.detectChanges();
    fixture.componentInstance.alternarMenuMovil();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('main').hasAttribute('inert')).toBe(true);
    expect(fixture.componentInstance.menuMovilAbierto()).toBe(true);
    window.dispatchEvent(new Event('resize'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('main').hasAttribute('inert')).toBe(false);
    expect(fixture.componentInstance.menuMovilAbierto()).toBe(false);
  });
});
