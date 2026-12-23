import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { TemaShell } from '@inter/mf-contrato';
import { LucideDynamicIcon, LucideFile } from '@lucide/angular';

import type { MenuCompuesto } from '../../../core/menu/models/menu-compuesto.model';
import { ICONOS_SHELL } from '../../../shared/constants/iconos.constants';
import { SidebarComponent } from './sidebar.component';

const opciones: MenuCompuesto = [
  {
    clave: 'gobierno',
    etiqueta: 'Gobierno de Procesos',
    rutaCatalogo: '/catalogo/procesos',
    hijos: [
      {
        clave: 'frente',
        etiqueta: 'Frente de proyectos',
        rutaCatalogo: '/catalogo/proyectos',
        hijos: [
          {
            clave: 'planeacion',
            etiqueta: 'Planeación',
            mfId: 'planeacion',
            ruta: '/aplicaciones/planeacion',
            hijos: [
              { clave: 'resumen', etiqueta: 'Resumen', ruta: '/aplicaciones/planeacion' },
              {
                clave: 'gestion',
                etiqueta: 'Gestión',
                hijos: [
                  {
                    clave: 'bandeja',
                    etiqueta: 'Bandeja',
                    ruta: '/aplicaciones/planeacion/bandeja',
                  },
                ],
              },
            ],
          },
          {
            clave: 'arquitectura',
            etiqueta: 'Arquitectura TI',
            mfId: 'arquitectura',
            ruta: '/aplicaciones/arquitectura',
          },
        ],
      },
      {
        clave: 'directo',
        etiqueta: 'Acceso directo',
        mfId: 'directo',
        ruta: '/aplicaciones/directo',
      },
    ],
  },
  {
    clave: 'datos',
    etiqueta: 'Gobierno de Datos',
    rutaCatalogo: '/catalogo/datos',
    hijos: [
      {
        clave: 'base',
        etiqueta: 'Base de conocimientos',
        mfId: 'base',
        ruta: '/aplicaciones/base',
      },
    ],
  },
];
const rutaInterna = '/aplicaciones/planeacion/bandeja?estado=pendiente#resumen';

/** Renderiza el menú con una ruta y un ancho iniciales antes de simular la navegación. */
async function preparar(entradas: MenuCompuesto = opciones, ruta = '/', colapsado = false) {
  const fixture = TestBed.createComponent(SidebarComponent);
  fixture.componentRef.setInput('opciones', entradas);
  fixture.componentRef.setInput('rutaActual', ruta);
  fixture.componentRef.setInput('colapsado', colapsado);
  fixture.detectChanges();
  await fixture.whenStable();
  return fixture;
}
/** Espera los efectos que restauran el foco y el desplazamiento después de cambiar la rama. */
async function renderizar(fixture: ComponentFixture<SidebarComponent>) {
  fixture.detectChanges();
  await fixture.whenStable();
}
/** Busca el control en la instancia de prueba, incluido el panel flotante cuando está abierto. */
function nodo<T extends HTMLElement = HTMLButtonElement>(fixture: ComponentFixture<SidebarComponent>, selector: string): T {
  return fixture.nativeElement.querySelector(selector) as T;
}
/** Simula una selección y espera que Angular sustituya las opciones del nivel anterior. */
async function pulsar(fixture: ComponentFixture<SidebarComponent>, selector: string) {
  nodo(fixture, selector).click();
  await renderizar(fixture);
}
/** Obtiene el camino explorado independientemente de la selección que marca la URL. */
function clavesAbiertas(fixture: ComponentFixture<SidebarComponent>) {
  return fixture.componentInstance.ramaAbierta().map((entrada) => entrada.clave);
}
/** Recorre los niveles superiores mediante el mismo control de regreso que utiliza el usuario. */
async function volver(fixture: ComponentFixture<SidebarComponent>, niveles = 1) {
  for (let nivel = 0; nivel < niveles; nivel++) await pulsar(fixture, '.volver-nivel');
}

/**
 * Simula una posición independiente por lista porque el menú de prueba es demasiado corto para producir
 * desplazamiento real.
 */
function simularDesplazamiento(): void {
  const posiciones = new WeakMap<Element, number>();
  spyOnProperty(Element.prototype, 'scrollTop', 'get').and.callFake(function (this: Element) {
    return posiciones.get(this) ?? 0;
  });
  spyOnProperty(Element.prototype, 'scrollTop', 'set').and.callFake(function (this: Element, posicion: number) {
    posiciones.set(this, posicion);
  });
}

describe('SidebarComponent por niveles', () => {
  beforeEach(() => TestBed.configureTestingModule({ imports: [SidebarComponent], providers: [provideRouter([])] }));

  it('muestra las opciones del nivel directamente y mantiene el foco al entrar', async () => {
    const fixture = await preparar();
    expect(nodo(fixture, 'input[type="search"]')).toBeNull();
    await pulsar(fixture, '[data-clave="gobierno"]');
    expect(clavesAbiertas(fixture)).toEqual(['gobierno']);
    const regreso = nodo(fixture, '.volver-nivel');
    expect(regreso.querySelectorAll('svg').length).toBe(1);
    expect(regreso.textContent?.trim()).toBe('Volver al menú principal');
    expect(document.activeElement).toBe(nodo(fixture, '[data-clave="frente"]'));
  });

  it('mantiene el nivel del MF y permite plegar los hijos sin perder el contexto activo', async () => {
    const base = '/aplicaciones/gestion';
    const menu: MenuCompuesto = [
      {
        clave: 'gestion',
        etiqueta: 'Gestión',
        ruta: base,
        mfId: 'gestion',
        hijos: [
          {
            clave: 'proyectos',
            etiqueta: 'Proyectos',
            ruta: base + '/proyectos',
            hijos: [
              { clave: 'ficha', etiqueta: 'Información', ruta: base + '/informacion/123' },
              { clave: 'plan', etiqueta: 'Planeación', ruta: base + '/plan/123' },
            ],
          },
          { clave: 'reportes', etiqueta: 'Reportes', ruta: base + '/reportes' },
        ],
      },
    ];
    const fixture = await preparar(menu, base + '/informacion/123');
    expect(clavesAbiertas(fixture)).toEqual(['gestion']);
    expect(nodo(fixture, '[data-clave="reportes"]')).not.toBeNull();
    expect(nodo(fixture, '[data-clave="proyectos"]').getAttribute('href')).toBe(base + '/proyectos');
    expect(nodo(fixture, '.subitems [aria-current="page"]').textContent).toContain('Información');
    const flecha = nodo(fixture, '.desplegar');
    expect(flecha.getAttribute('aria-controls')).toBe(nodo(fixture, '.subitems').id);
    const navegar = spyOn(fixture.componentInstance.navegacionSolicitada, 'emit');
    await pulsar(fixture, '.desplegar');
    expect(navegar).not.toHaveBeenCalled();
    expect(flecha.getAttribute('aria-expanded')).toBe('false');
    expect(nodo(fixture, '.subitems').hidden).toBeTrue();
    expect(nodo(fixture, '[data-clave="proyectos"] .indicador-rama')).not.toBeNull();
    fixture.componentRef.setInput('tema', TemaShell.Oscuro);
    fixture.componentRef.setInput('rutaActual', base + '/informacion/123?tab=1');
    await renderizar(fixture);
    expect(nodo(fixture, '.subitems').hidden).toBeTrue();
    fixture.componentRef.setInput('rutaActual', base + '/plan/123');
    await renderizar(fixture);
    expect(nodo(fixture, '.subitems').hidden).toBeFalse();
    expect(nodo(fixture, '.subitems [aria-current="page"]').textContent).toContain('Planeación');
    fixture.componentRef.setInput('rutaActual', base + '/proyectos');
    await renderizar(fixture);
    expect(nodo(fixture, '.desplegar')).toBeNull();
    expect(nodo(fixture, '.subitems')).toBeNull();
    expect(nodo(fixture, '[data-clave="proyectos"]').getAttribute('aria-current')).toBe('page');
  });

  it('selecciona gobierno y frente desde el centro sin expandir el aside y conserva las marcas al explorar', async () => {
    const fixture = await preparar(opciones, '/catalogo/procesos');
    const navegar = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    expect(clavesAbiertas(fixture)).toEqual([]);
    expect(nodo(fixture, '[data-clave="gobierno"]').classList.contains('opcion--activa')).toBe(true);
    expect(nodo(fixture, '[data-clave="gobierno"] .indicador-rama')).toBeNull();
    fixture.componentRef.setInput('rutaActual', '/catalogo/proyectos');
    await renderizar(fixture);
    expect(clavesAbiertas(fixture)).toEqual([]);
    expect(nodo(fixture, '[data-clave="gobierno"] .indicador-rama')).not.toBeNull();
    await pulsar(fixture, '[data-clave="gobierno"]');
    const frente = nodo(fixture, '[data-clave="frente"]');
    expect(frente.classList.contains('opcion--activa')).toBe(true);
    expect(frente.getAttribute('aria-current')).toBe('location');
    expect(frente.querySelector('.indicador-rama')).not.toBeNull();
    await volver(fixture);
    expect(navegar).toHaveBeenCalledOnceWith('/');
    fixture.componentRef.setInput('rutaActual', '/');
    await renderizar(fixture);
    await pulsar(fixture, '[data-clave="datos"]');
    expect(nodo(fixture, '.grupo.opcion--activa')).toBeNull();
    expect(clavesAbiertas(fixture)).toEqual(['datos']);
    expect(nodo(fixture, '.indicador-rama')).toBeNull();
  });

  for (const ruta of ['/catalogo/proyectos?origen=busqueda#resultado', '/aplicaciones?filtro=datos', '/catalogo#listado']) {
    it(`la flecha izquierda muestra el padre del menú desde ${ruta}`, async () => {
      const fixture = await preparar(opciones, ruta);
      const navegar = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
      await pulsar(fixture, '[data-clave="gobierno"]');
      await pulsar(fixture, '[data-clave="frente"]');
      expect(navegar).not.toHaveBeenCalled();
      nodo(fixture, '[data-clave="planeacion"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
      await renderizar(fixture);
      expect(clavesAbiertas(fixture)).toEqual(['gobierno']);
      expect(navegar).toHaveBeenCalledOnceWith('/catalogo/procesos');
    });
  }

  it('conserva la pantalla si el padre ya está abierto en el centro', async () => {
    const fixture = await preparar(opciones, '/catalogo/procesos?origen=inicio');
    const navegar = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    await pulsar(fixture, '[data-clave="gobierno"]');
    await pulsar(fixture, '[data-clave="frente"]');
    await volver(fixture);
    expect(clavesAbiertas(fixture)).toEqual(['gobierno']);
    expect(navegar).not.toHaveBeenCalled();
  });

  it('las rutas de gobierno, frente e Inicio conservan la exploración independiente del aside', async () => {
    const fixture = await preparar();
    await pulsar(fixture, '[data-clave="gobierno"]');
    for (const ruta of ['/catalogo/datos', '/catalogo/frente', '/']) {
      fixture.componentRef.setInput('rutaActual', ruta);
      await renderizar(fixture);
      expect(clavesAbiertas(fixture)).toEqual(['gobierno']);
      expect(nodo(fixture, '[data-clave="frente"]')).not.toBeNull();
    }
  });

  for (const explorado of [false, true]) {
    it(`al salir del MF conserva la exploración o recupera su padre real (explorado: ${explorado})`, async () => {
      const fixture = await preparar(opciones, rutaInterna);
      if (explorado) {
        await volver(fixture, 3);
        await pulsar(fixture, '[data-clave="datos"]');
      }
      fixture.componentRef.setInput('rutaActual', '/catalogo/procesos');
      await renderizar(fixture);
      expect(clavesAbiertas(fixture)).toEqual(explorado ? ['datos'] : ['gobierno', 'frente']);
      expect(nodo(fixture, '[data-clave="gestion"]')).toBeNull();
    });
  }

  it('muestra solo hijos inmediatos y explora sin navegar ni cerrar el móvil', async () => {
    const fixture = await preparar();
    const navegar = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    const seleccionar = jasmine.createSpy('seleccionar');
    fixture.componentInstance.navegacionSolicitada.subscribe(seleccionar);
    expect(nodo(fixture, '.volver-nivel')).toBeNull();
    expect(nodo(fixture, '[data-clave="datos"]')).not.toBeNull();
    await pulsar(fixture, '[data-clave="gobierno"]');
    expect(clavesAbiertas(fixture)).toEqual(['gobierno']);
    expect(nodo(fixture, '[data-clave="datos"]')).toBeNull();
    expect(nodo(fixture, '.volver-nivel').textContent).toContain('Volver al menú principal');
    expect(nodo(fixture, '.opciones [data-clave="gobierno"]')).toBeNull();
    await pulsar(fixture, '[data-clave="frente"]');
    expect(clavesAbiertas(fixture)).toEqual(['gobierno', 'frente']);
    expect(nodo(fixture, '[data-clave="directo"]')).toBeNull();
    expect(nodo(fixture, '.volver-nivel').textContent?.trim()).toBe('Volver a Gobierno de Procesos');
    expect(nodo(fixture, '[data-clave="planeacion"]').getAttribute('href')).toBe('/aplicaciones/planeacion');
    expect(navegar).not.toHaveBeenCalled();
    expect(seleccionar).not.toHaveBeenCalled();
  });

  it('vuelve de uno en uno y recupera hermanos, foco y scroll de cada nivel', async () => {
    simularDesplazamiento();
    const fixture = await preparar();
    nodo<HTMLElement>(fixture, '.opciones').scrollTop = 120;
    await pulsar(fixture, '[data-clave="gobierno"]');
    await pulsar(fixture, '[data-clave="frente"]');
    await volver(fixture);
    expect(clavesAbiertas(fixture)).toEqual(['gobierno']);
    expect(document.activeElement).toBe(nodo(fixture, '[data-clave="frente"]'));
    await volver(fixture);
    expect(clavesAbiertas(fixture)).toEqual([]);
    expect(nodo(fixture, '[data-clave="datos"]')).not.toBeNull();
    expect(document.activeElement).toBe(nodo(fixture, '[data-clave="gobierno"]'));
    expect(nodo<HTMLElement>(fixture, '.opciones').scrollTop).toBe(120);
  });

  it('un enlace profundo recupera el recorrido y marca únicamente su página efectiva', async () => {
    const fixture = await preparar(opciones, rutaInterna);
    expect(clavesAbiertas(fixture)).toEqual(['gobierno', 'frente', 'planeacion']);
    const activos = fixture.nativeElement.querySelectorAll('a[aria-current="page"]');
    expect(activos.length).toBe(1);
    expect(activos[0].textContent).toContain('Bandeja');
    expect(nodo(fixture, '.volver-nivel').textContent?.trim()).toBe('Ver menú de Frente de proyectos');
    expect(nodo(fixture, '[data-clave="gestion"]').getAttribute('aria-expanded')).toBe('true');
    expect(nodo(fixture, '.subitems [data-clave="bandeja"]')).toBe(activos[0]);
    expect(nodo(fixture, '[data-clave="resumen"]')).not.toBeNull();
  });

  it('cambia el texto y el icono según la pantalla aunque el menú permanezca en el mismo nivel', async () => {
    const fixture = await preparar(opciones, rutaInterna);
    const boton = () => nodo(fixture, '.volver-nivel');
    const icono = () => fixture.debugElement.query(By.css('.volver-nivel svg')).injector.get(LucideDynamicIcon).lucideIcon();

    await volver(fixture, 2);
    expect(boton().textContent?.trim()).toBe('Ver menú principal');
    expect(icono()).toBe(ICONOS_SHELL.menu);

    fixture.componentRef.setInput('rutaActual', '/catalogo/procesos');
    await renderizar(fixture);
    expect(boton().textContent?.trim()).toBe('Volver al menú principal');
    expect(icono()).toBe(ICONOS_SHELL['arrow-left']);
  });

  it('volver al catálogo y elegir el MF activo conserva destino, recorrido y scroll', async () => {
    simularDesplazamiento();
    const fixture = await preparar(opciones, rutaInterna);
    const navegar = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    nodo<HTMLElement>(fixture, '.opciones').scrollTop = 44;
    await volver(fixture);
    expect(navegar).not.toHaveBeenCalled();
    expect(clavesAbiertas(fixture)).toEqual(['gobierno', 'frente']);
    expect(nodo(fixture, 'a[data-clave="planeacion"]').getAttribute('href')).toBe(rutaInterna);
    nodo<HTMLElement>(fixture, '.opciones').scrollTop = 88;
    await pulsar(fixture, 'a[data-clave="planeacion"]');
    expect(navegar).toHaveBeenCalledWith(TestBed.inject(Router).parseUrl(rutaInterna), jasmine.any(Object));
    expect(clavesAbiertas(fixture)).toEqual(['gobierno', 'frente', 'planeacion']);
    expect(nodo<HTMLElement>(fixture, '.opciones').scrollTop).toBe(44);
  });

  it('los modificadores conservan la exploración y los enlaces nativos', async () => {
    const fixture = await preparar(opciones, rutaInterna);
    await volver(fixture);
    const cerrar = jasmine.createSpy('cerrar');
    fixture.componentInstance.navegacionSolicitada.subscribe(cerrar);
    const navegar = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    nodo(fixture, 'a[data-clave="planeacion"]').dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: true }));
    await renderizar(fixture);
    expect(clavesAbiertas(fixture)).toEqual(['gobierno', 'frente']);
    expect(cerrar).not.toHaveBeenCalled();
    expect(navegar).not.toHaveBeenCalled();
  });

  it('actualizar el mismo catálogo o cambiar tema no deshace la exploración manual', async () => {
    const fixture = await preparar(opciones, rutaInterna);
    await volver(fixture, 3);
    fixture.componentRef.setInput('opciones', structuredClone(opciones));
    fixture.componentRef.setInput('tema', TemaShell.Oscuro);
    await renderizar(fixture);
    expect(clavesAbiertas(fixture)).toEqual([]);
    expect(nodo(fixture, '[aria-label="Cambiar a tema claro"]')).not.toBeNull();
  });

  it('un menú que llega después del montaje incorpora su contexto desde la URL', async () => {
    const sinContribucion = structuredClone(opciones);
    const mf = sinContribucion[0]!.hijos![0]!.hijos![0]!;
    const provisional = [
      {
        ...sinContribucion[0]!,
        hijos: [{ ...sinContribucion[0]!.hijos![0]!, hijos: [{ ...mf, hijos: undefined }] }],
      },
    ];
    const fixture = await preparar(provisional, rutaInterna);
    expect(clavesAbiertas(fixture)).toEqual(['gobierno', 'frente']);
    expect(nodo(fixture, 'a[data-clave="planeacion"]')).not.toBeNull();
    fixture.componentRef.setInput('opciones', opciones);
    await renderizar(fixture);
    expect(clavesAbiertas(fixture)).toEqual(['gobierno', 'frente', 'planeacion']);
    expect(nodo(fixture, 'a[aria-current="page"]').textContent).toContain('Bandeja');
  });

  it('un MF sin menú conserva su enlace activo y sus hermanos en el catálogo', async () => {
    const fixture = await preparar(opciones, rutaInterna);
    fixture.componentRef.setInput(
      'opciones',
      opciones.map((gobierno) => ({
        ...gobierno,
        hijos: gobierno.hijos?.map((frente) => ({
          ...frente,
          hijos: frente.hijos?.map((mf) => (mf.mfId === 'arquitectura' ? { ...mf, hijos: [] } : mf)),
        })),
      })),
    );
    fixture.componentRef.setInput('rutaActual', '/aplicaciones/arquitectura/detalle?origen=portal');
    await renderizar(fixture);
    expect(clavesAbiertas(fixture)).toEqual(['gobierno', 'frente']);
    expect(nodo(fixture, 'a[aria-current="page"]').textContent).toContain('Arquitectura TI');
    expect(nodo(fixture, 'a[data-clave="planeacion"]')).not.toBeNull();
    expect(nodo(fixture, '.volver-nivel').textContent?.trim()).toBe('Ver menú de Gobierno de Procesos');
    expect(fixture.nativeElement.textContent).not.toContain('Gestión');
  });

  it('retirar la contribución elimina sus opciones y conserva el acceso del catálogo', async () => {
    const fixture = await preparar(opciones, rutaInterna);
    const reemplazo: MenuCompuesto = [
      {
        ...opciones[0]!,
        hijos: [
          {
            ...opciones[0]!.hijos![0]!,
            hijos: [{ ...opciones[0]!.hijos![0]!.hijos![0]!, hijos: undefined }],
          },
        ],
      },
    ];
    fixture.componentRef.setInput('opciones', reemplazo);
    await renderizar(fixture);
    expect(clavesAbiertas(fixture)).toEqual(['gobierno', 'frente']);
    expect(nodo(fixture, '[data-clave="gestion"]')).toBeNull();
    expect(fixture.nativeElement.querySelectorAll('.opciones li').length).toBe(1);
    expect(nodo(fixture, 'a[data-clave="planeacion"]').getAttribute('href')).toBe('/aplicaciones/planeacion');
    expect(nodo(fixture, 'a[data-clave="planeacion"]').hasAttribute('aria-current')).toBe(false);
    expect(fixture.componentInstance.claveSeleccionada()).toBe('frente');
  });

  it('conserva selección y punto del frente central mientras un MF no publica un montaje válido', async () => {
    const fixture = await preparar(opciones, '/catalogo/proyectos');
    fixture.componentRef.setInput('rutaActual', '/aplicaciones/arquitectura?fallo=1');
    await renderizar(fixture);
    expect(clavesAbiertas(fixture)).toEqual([]);
    expect(nodo(fixture, '[data-clave="gobierno"]').classList.contains('opcion--activa')).toBe(true);
    expect(nodo(fixture, '[data-clave="gobierno"] .indicador-rama')).not.toBeNull();
    await pulsar(fixture, '[data-clave="gobierno"]');
    expect(nodo(fixture, '[data-clave="frente"]').classList.contains('opcion--activa')).toBe(true);
    expect(nodo(fixture, '[data-clave="frente"] .indicador-rama')).not.toBeNull();
    await pulsar(fixture, '[data-clave="frente"]');
    expect(nodo(fixture, '[data-clave="arquitectura"]').hasAttribute('aria-current')).toBe(false);
    expect(nodo(fixture, '[data-clave="arquitectura"]').getAttribute('href')).toBe('/aplicaciones/arquitectura');
  });

  it('una carga fallida conserva el nivel explorado y reelegirla no abre un menú vacío', async () => {
    const fixture = await preparar();
    spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    await pulsar(fixture, '[data-clave="gobierno"]');
    await pulsar(fixture, '[data-clave="frente"]');
    fixture.componentRef.setInput('rutaActual', '/aplicaciones/arquitectura');
    await renderizar(fixture);
    expect(clavesAbiertas(fixture)).toEqual(['gobierno', 'frente']);
    await pulsar(fixture, 'a[data-clave="arquitectura"]');
    expect(clavesAbiertas(fixture)).toEqual(['gobierno', 'frente']);
    expect(nodo(fixture, 'a[data-clave="planeacion"]')).not.toBeNull();
  });

  it('al aceptar un menú vacío marca el acceso sin abrir un nivel en blanco', async () => {
    const provisional: MenuCompuesto = [
      {
        clave: 'gobierno',
        etiqueta: 'Gobierno',
        hijos: [
          {
            clave: 'sin-menu',
            etiqueta: 'Sin menú',
            mfId: 'sin-menu',
            ruta: '/aplicaciones/sin-menu',
          },
        ],
      },
    ];
    const fixture = await preparar(provisional, '/aplicaciones/sin-menu');
    expect(clavesAbiertas(fixture)).toEqual(['gobierno']);
    expect(nodo(fixture, 'a[aria-current="page"]')).toBeNull();
    fixture.componentRef.setInput('opciones', [
      {
        ...provisional[0]!,
        hijos: [{ ...provisional[0]!.hijos![0]!, hijos: [] }],
      },
    ]);
    await renderizar(fixture);
    expect(clavesAbiertas(fixture)).toEqual(['gobierno']);
    expect(nodo(fixture, 'a[aria-current="page"]').textContent).toContain('Sin menú');
  });

  it('omite el enlace que repite la raíz del MF y al volver marca el padre con franja y punto', async () => {
    const ruta = '/aplicaciones/administracion';
    const aplicacion = {
      clave: 'admin',
      etiqueta: 'Administración',
      mfId: 'administracion',
      ruta,
      hijos: [{ clave: 'raiz', etiqueta: 'Administración del sistema', ruta }],
    };
    const plataforma = { clave: 'plataforma', etiqueta: 'Plataforma DATOS', hijos: [aplicacion] };
    const fixture = await preparar([plataforma, opciones[1]!], ruta + '?origen=portal#seccion');
    expect(clavesAbiertas(fixture)).toEqual(['plataforma']);
    expect(fixture.componentInstance.claveActiva()).toBe('admin');
    expect(nodo(fixture, '[data-clave="raiz"]')).toBeNull();
    expect(nodo(fixture, 'a[aria-current="page"]').getAttribute('href')).toBe(ruta + '?origen=portal#seccion');
    await volver(fixture);
    const padre = nodo(fixture, '[data-clave="plataforma"]');
    expect(padre.classList.contains('opcion--activa')).toBeTrue();
    expect(padre.querySelector('.indicador-rama')).not.toBeNull();
    expect(padre.hasAttribute('aria-current')).toBeFalse();
    expect(nodo(fixture, '[data-clave="datos"].opcion--activa')).toBeNull();
    expect(document.activeElement).toBe(padre);
  });

  it('Inicio restablece el recorrido aunque la URL ya sea la raíz', async () => {
    const fixture = await preparar();
    spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    await pulsar(fixture, '[data-clave="gobierno"]');
    await pulsar(fixture, 'a.inicio');
    expect(clavesAbiertas(fixture)).toEqual([]);
  });

  it('Inicio descarta el desplazamiento del panel antes de restablecer el catálogo', async () => {
    simularDesplazamiento();
    const fixture = await preparar(opciones, '/', true);
    spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    await pulsar(fixture, '.disparador-panel');
    await pulsar(fixture, '.panel-sidebar [data-clave="gobierno"]');
    nodo<HTMLElement>(fixture, '.panel-sidebar .opciones').scrollTop = 140;
    await pulsar(fixture, 'a.inicio');
    fixture.componentRef.setInput('colapsado', false);
    await renderizar(fixture);
    expect(clavesAbiertas(fixture)).toEqual([]);
    expect(nodo<HTMLElement>(fixture, '.opciones').scrollTop).toBe(0);
  });

  it('compacto muestra el mismo nivel, conserva ids únicos y no solicita ampliar la barra', async () => {
    const fixture = await preparar(opciones, rutaInterna, true);
    const colapsar = jasmine.createSpy('colapsar');
    fixture.componentInstance.colapsoSolicitado.subscribe(colapsar);
    nodo(fixture, '.contexto-colapsado').dispatchEvent(new MouseEvent('pointerenter'));
    await renderizar(fixture);
    const panel = nodo<HTMLElement>(fixture, '.panel-sidebar');
    expect(panel.getAttribute('aria-label')).toBe('Navegación de aplicaciones');
    expect(panel.querySelectorAll('.opciones li').length).toBe(3);
    expect(panel.querySelector('.volver-nivel')?.textContent?.trim()).toBe('Ver menú de Frente de proyectos');
    expect(nodo(fixture, '.disparador-panel').getAttribute('aria-controls')).toBe(panel.id);
    const ids = [...fixture.nativeElement.querySelectorAll('[id]')].map((n: Element) => n.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(colapsar).not.toHaveBeenCalled();
  });

  for (const accion of ['click', 'ArrowRight'] as const) {
    it(`entra al panel por ${accion} y Escape restaura el foco sin reabrirlo`, async () => {
      const fixture = await preparar(opciones, '/', true);
      const origen = nodo(fixture, '.disparador-panel');
      origen.focus();
      await renderizar(fixture);
      expect(nodo(fixture, '.panel-sidebar')).toBeNull();
      if (accion === 'click') origen.click();
      else origen.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      await renderizar(fixture);
      expect(nodo(fixture, '.panel-sidebar').contains(document.activeElement)).toBe(true);
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await renderizar(fixture);
      expect(nodo(fixture, '.panel-sidebar')).toBeNull();
      expect(document.activeElement).toBe(origen);
    });
  }

  it('permite cruzar al panel y recorrer grupos sin abrir otro panel ni navegar', async () => {
    const fixture = await preparar(opciones, '/', true);
    const origen = nodo(fixture, '.disparador-panel');
    nodo(fixture, '.contexto-colapsado').dispatchEvent(new MouseEvent('pointerenter'));
    await renderizar(fixture);
    const panel = nodo(fixture, '.panel-sidebar');
    nodo(fixture, '.contexto-colapsado').dispatchEvent(new MouseEvent('pointerleave', { relatedTarget: panel }));
    panel.dispatchEvent(new MouseEvent('pointerleave', { relatedTarget: origen }));
    await pulsar(fixture, '.panel-sidebar [data-clave="gobierno"]');
    expect(nodo(fixture, '.panel-sidebar')).toBe(panel);
    expect(panel.contains(document.activeElement)).toBe(true);
    await pulsar(fixture, '.panel-sidebar [data-clave="frente"]');
    expect(nodo(fixture, '.panel-sidebar')).toBe(panel);
    expect(clavesAbiertas(fixture)).toEqual(['gobierno', 'frente']);
  });

  for (const { nombre, valor } of [
    { nombre: 'colapsado', valor: false },
    { nombre: 'movilAbierto', valor: true },
    { nombre: 'interaccionSuspendida', valor: true },
    { nombre: 'opciones', valor: [] },
    { nombre: 'rutaActual', valor: '/aplicaciones/planeacion' },
  ]) {
    it(`cierra el panel al cambiar ${nombre}`, async () => {
      const fixture = await preparar(opciones, '/', true);
      nodo(fixture, '.disparador-panel').click();
      await renderizar(fixture);
      expect(nodo(fixture, '.panel-sidebar')).not.toBeNull();
      fixture.componentRef.setInput(nombre, valor);
      await renderizar(fixture);
      expect(nodo(fixture, '.panel-sidebar')).toBeNull();
    });
  }

  it('descarta el panel por clic externo y por cambio de viewport', async () => {
    const fixture = await preparar(opciones, '/', true);
    for (const cerrar of [() => document.body.click(), () => window.dispatchEvent(new Event('resize'))]) {
      nodo(fixture, '.disparador-panel').click();
      await renderizar(fixture);
      expect(nodo(fixture, '.panel-sidebar')).not.toBeNull();
      cerrar();
      await renderizar(fixture);
      expect(nodo(fixture, '.panel-sidebar')).toBeNull();
    }
  });

  it('sin opciones conserva solo Inicio en la navegación y omite mensajes, separadores y paneles', async () => {
    const fixture = await preparar([], '/inicio');
    for (const colapsado of [false, true]) {
      fixture.componentRef.setInput('colapsado', colapsado);
      await renderizar(fixture);
      expect(nodo(fixture, 'nav').children.length).toBe(1);
      expect(nodo(fixture, 'nav .inicio').getAttribute('aria-current')).toBe('page');
      expect(nodo(fixture, 'app-estado-contenido, .panel-sidebar')).toBeNull();
      expect(nodo(fixture, '.controles .control')).not.toBeNull();
    }
  });

  it('cierra el móvil con su control y comunica el tema sin alterar el ancho', async () => {
    const fixture = await preparar(opciones);
    const cerrar = jasmine.createSpy('cerrar'),
      tema = jasmine.createSpy('tema'),
      colapsar = jasmine.createSpy('colapsar');
    fixture.componentInstance.cerrarMovilSolicitado.subscribe(cerrar);
    fixture.componentInstance.temaSolicitado.subscribe(tema);
    fixture.componentInstance.colapsoSolicitado.subscribe(colapsar);
    fixture.componentRef.setInput('movilAbierto', true);
    await renderizar(fixture);
    await pulsar(fixture, '[aria-label="Cambiar a tema oscuro"]');
    await pulsar(fixture, '[aria-label="Cerrar menú de aplicaciones"]');
    expect(cerrar).toHaveBeenCalledTimes(1);
    expect(tema).toHaveBeenCalledTimes(1);
    expect(colapsar).not.toHaveBeenCalled();
  });

  it('resuelve iconos propios y usa Lucide neutro ante claves ajenas o heredadas', async () => {
    const fixture = await preparar([{ clave: 'documento', etiqueta: 'Documento', ruta: '/documento', icono: 'constructor' }]);
    expect(fixture.componentInstance.icono('home')).toBe(ICONOS_SHELL.home);
    for (const clave of [undefined, '', 'constructor', '__proto__', 'ajena'])
      expect(fixture.componentInstance.icono(clave)).toBe(LucideFile);
    const icono = fixture.debugElement.query(By.css('a[title="Documento"] svg'));
    expect(icono.injector.get(LucideDynamicIcon).lucideIcon()).toBe(LucideFile);
    expect(icono.nativeElement.querySelector('path')).not.toBeNull();
  });
});
