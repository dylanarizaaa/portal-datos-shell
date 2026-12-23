import { LucideChartColumn, LucideNetwork } from '@lucide/angular';
import { signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { By, Title } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';

import { TipoEntradaCatalogo } from '../../../../core/microfrontends/catalogo/enums/tipo-entrada-catalogo.enum';
import type { CatalogoMf, EntradaCatalogo, EntradaMicrofrontend } from '../../../../core/microfrontends/catalogo/models/catalogo-mf.model';
import { CatalogoMfService } from '../../../../core/microfrontends/catalogo/services/catalogo-mf.service';
import { TarjetaInicioComponent } from '../../components/tarjeta-inicio/tarjeta-inicio.component';
import { InicioPageComponent } from './inicio-page.component';

/** Crea una aplicación del catálogo con etiqueta y destino identificables en las tarjetas. */
function aplicacion(id: string, etiqueta = id): EntradaMicrofrontend {
  return {
    id,
    etiqueta,
    descripcion: 'Herramienta de ' + etiqueta,
    icono: 'file',
    activo: true,
    tipo: TipoEntradaCatalogo.Microfrontend,
    url: '/mf/' + id + '/remoteEntry.json',
  };
}
/** Construye un grupo anidable para probar la navegación entre gobiernos, frentes y subfrentes. */
function gobierno(id: string, etiqueta: string, hijos: readonly EntradaCatalogo[]): CatalogoMf {
  return {
    id,
    etiqueta,
    hijos,
    descripcion: 'Aplicaciones de ' + etiqueta,
    icono: 'network',
    activo: true,
    tipo: TipoEntradaCatalogo.Catalogo,
  };
}
const procesos = gobierno('procesos', 'Gobierno de Procesos', [
  gobierno('frentes', 'Frentes de gestión', [aplicacion('planeacion', 'Planeación')]),
  aplicacion('gestion', 'Gestión de procesos'),
]);
const datos = gobierno('datos', 'Gobierno de Datos', [aplicacion('analitica', 'Analítica')]);

describe('Inicio contextual', () => {
  let fixture: ComponentFixture<InicioPageComponent>;
  const arbol = signal<readonly CatalogoMf[]>([]);
  const listo = signal(true),
    cargando = signal(false),
    error = signal(false);
  const refrescar = jasmine.createSpy('refrescar').and.callFake(async (): Promise<void> => undefined);

  /** Simula el parámetro enlazado por el enrutador y espera a que se estabilice la vista de Inicio. */
  async function mostrar(id?: string) {
    fixture.componentRef.setInput('catalogoId', id);
    fixture.detectChanges();
    await fixture.whenStable();
  }
  /** Limita la consulta al DOM de la instancia de Inicio que se está probando. */
  function nodo<T extends HTMLElement = HTMLElement>(selector: string): T {
    return fixture.nativeElement.querySelector(selector) as T;
  }

  beforeEach(async () => {
    spyOn(window, 'scrollTo').and.callFake(() => undefined);
    arbol.set([procesos, datos]);
    listo.set(true);
    cargando.set(false);
    error.set(false);
    refrescar.calls.reset();
    const catalogo = {
      arbol,
      listo,
      cargando,
      error,
      refrescar,
    } satisfies Pick<CatalogoMfService, 'arbol' | 'listo' | 'cargando' | 'error' | 'refrescar'>;
    await TestBed.configureTestingModule({
      imports: [InicioPageComponent],
      providers: [provideRouter([]), { provide: CatalogoMfService, useValue: catalogo }],
    }).compileComponents();
    fixture = TestBed.createComponent(InicioPageComponent);
  });
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  /** Escribe en el campo real y deja que Angular calcule los resultados de la rama. */
  async function buscar(texto: string) {
    const campo = nodo<HTMLInputElement>('input');
    campo.focus();
    campo.value = texto;
    campo.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();
    return campo;
  }

  it('actualiza la pestaña al cambiar de nivel o recibir el catálogo sin volver a consultarlo', async () => {
    const titulo = TestBed.inject(Title);
    await mostrar();
    expect(titulo.getTitle()).toBe('Inicio · DATOS');
    await mostrar('procesos');
    expect(titulo.getTitle()).toBe('Gobierno de Procesos · DATOS');
    await mostrar('frentes');
    expect(titulo.getTitle()).toBe('Frentes de gestión · DATOS');
    arbol.set([datos]);
    fixture.detectChanges();
    expect(titulo.getTitle()).toBe('Catálogo no disponible · DATOS');
    fixture.componentRef.setInput('todas', true);
    await mostrar();
    expect(titulo.getTitle()).toBe('Todas las aplicaciones · DATOS');
    expect(refrescar).not.toHaveBeenCalled();
  });

  it('cuenta los aplicativos visibles y ofrece acceso directo solo a los grupos con uno', async () => {
    const original = structuredClone(arbol());
    await mostrar();
    expect(nodo('h1').textContent).toContain('Bienvenidos al Portal de Datos');
    expect(nodo('.texto-bienvenida a').textContent).toContain('Ver 3 aplicaciones');
    expect(nodo('.texto-bienvenida a').getAttribute('href')).toBe('/aplicaciones');
    const tarjetas = fixture.nativeElement.querySelectorAll('.card-gobierno');
    expect(tarjetas.length).toBe(2);
    expect(tarjetas[0].getAttribute('href')).toBe('/catalogo/procesos');
    expect(tarjetas[0].textContent).toContain('2 aplicaciones');
    expect(tarjetas[1].getAttribute('href')).toBe('/aplicaciones/analitica');
    expect(tarjetas[1].textContent).toContain('Analítica');
    expect(arbol()).toEqual(original);
    expect(refrescar).not.toHaveBeenCalled();
  });

  it('reacciona a los cambios del catálogo y mantiene visibles los gobiernos adicionales', async () => {
    arbol.set(Array.from({ length: 6 }, (_, i) => gobierno('g' + i, 'Grupo ' + i, [aplicacion('app' + i)])));
    await mostrar();
    expect(fixture.nativeElement.querySelectorAll('.card-gobierno').length).toBe(6);
    expect(nodo('.otros .card-gobierno').getAttribute('href')).toBe('/aplicaciones/app4');
    arbol.set([gobierno('g', 'Grupo', [gobierno('f', 'Frente', [aplicacion('uno', 'Única')])])]);
    await mostrar();
    expect(nodo('.texto-bienvenida a').textContent).toContain('Ver 1 aplicación');
    expect(nodo('.card-gobierno').getAttribute('href')).toBe('/aplicaciones/uno');
    expect(nodo('.otros')).toBeNull();
  });

  it('mantiene los frentes dentro de su gobierno y cuenta y busca en todos sus descendientes', async () => {
    const productos = gobierno('productos-de-datos', 'Productos regionales', [
      aplicacion('uno', 'Predicción de envíos'),
      gobierno('equipo', 'Equipo', [aplicacion('dos', 'Nuevas rutas')]),
    ]);
    arbol.set([gobierno('datos', 'Datos', [productos, aplicacion('otra', 'Otro acceso')])]);
    await mostrar();
    expect(nodo('.tarjeta h2').textContent).toBe('Datos');
    expect(nodo('.tarjeta p').textContent).toContain('3 aplicaciones');
    expect(nodo('.tarjeta').getAttribute('href')).toBe('/catalogo/datos');
    expect(fixture.nativeElement.querySelectorAll('.card-gobierno').length).toBe(1);
    expect(nodo('.texto-bienvenida a').textContent).toContain('Ver 3 aplicaciones');
    const campo = await buscar('ENVIOS prediccion');
    expect(nodo('app-bienvenida-inicio')).toBeNull();
    expect(nodo('.tarjeta').getAttribute('href')).toBe('/aplicaciones/uno');
    expect(nodo('.tarjeta p').textContent).toBe('Datos / Productos regionales');
    arbol.set([datos]);
    await mostrar();
    expect(nodo('.tarjeta')).toBeNull();
    expect(nodo('.sin-resultados').textContent).toContain('No encontramos');
    nodo('button[aria-label="Limpiar búsqueda"]').click();
    await mostrar();
    expect(document.activeElement).toBe(campo);
    expect(nodo('.tarjeta').getAttribute('href')).toBe('/aplicaciones/analitica');
  });

  it('conserva los textos del BFF y solo indexa la descripción vigente de Administración', async () => {
    const admin = {
      ...aplicacion('administracion', 'Administración del sistema'),
      descripcion: 'Administra los catálogos y las aplicaciones del portal.',
    };
    const configuracion = gobierno('configuracion', 'Configuración', [admin]);
    arbol.set([configuracion]);
    await mostrar();
    expect(nodo('.tarjeta h2').textContent).toBe(configuracion.etiqueta);
    expect(nodo('.tarjeta p').textContent).toBe(admin.etiqueta);
    expect(nodo('.tarjeta').getAttribute('href')).toBe('/aplicaciones/administracion');
    expect(nodo('.circuito img')).not.toBeNull();
    await mostrar('configuracion');
    expect(nodo('.tarjeta h2').textContent).toBe(admin.etiqueta);
    expect(nodo('.tarjeta p').textContent).toBe(admin.descripcion);
    await buscar('gestiona');
    expect(nodo('.sin-resultados')).not.toBeNull();
    await buscar('administra portal');
    expect(nodo('.tarjeta h2').textContent).toBe(admin.etiqueta);
    arbol.set([{ ...configuracion, hijos: [{ ...admin, etiqueta: 'Mi consola', descripcion: 'Nuevo texto' }] }]);
    await mostrar('configuracion');
    expect(nodo('.sin-resultados')).not.toBeNull();
    await buscar('');
    expect(nodo('.tarjeta h2').textContent).toBe('Mi consola');
    expect(nodo('.tarjeta p').textContent).toBe('Nuevo texto');
    expect(refrescar).not.toHaveBeenCalled();
  });

  it('usa el icono del gobierno en Inicio y el de la aplicación dentro del catálogo', async () => {
    const admin = { ...aplicacion('administracion', 'Administración del sistema'), icono: 'chart' };
    arbol.set([gobierno('configuracion', 'Configuración', [admin])]);
    const tarjeta = () => fixture.debugElement.query(By.directive(TarjetaInicioComponent)).injector.get(TarjetaInicioComponent);
    await mostrar();
    expect(tarjeta().icono()).toBe(LucideNetwork);
    await mostrar('configuracion');
    expect(tarjeta().icono()).toBe(LucideChartColumn);
  });

  it('agrupa todas las aplicaciones por gobierno y actualiza la búsqueda y los conteos al perder acceso', async () => {
    fixture.componentRef.setInput('todas', true);
    await mostrar();
    expect(nodo('h1').textContent?.trim()).toBe('Todas las aplicaciones');
    expect(nodo('app-bienvenida-inicio')).toBeNull();
    expect(fixture.nativeElement.querySelectorAll('.grupo').length).toBe(2);
    expect(fixture.nativeElement.querySelectorAll('a.tarjeta[href^="/aplicaciones/"]').length).toBe(3);
    expect(nodo('.grupo h2 span').textContent?.trim()).toBe('2 aplicaciones');
    const input = nodo<HTMLInputElement>('input');
    input.value = 'frentes planeacion';
    input.dispatchEvent(new Event('input'));
    await mostrar();
    expect(nodo('a.tarjeta[href^="/aplicaciones/"] p').textContent).toBe('Gobierno de Procesos / Frentes de gestión');
    expect(nodo('a.tarjeta[href^="/aplicaciones/"]').getAttribute('href')).toBe('/aplicaciones/planeacion');
    arbol.set([datos]);
    await mostrar();
    expect(nodo('a.tarjeta[href^="/aplicaciones/"]')).toBeNull();
    expect(nodo('.sin-resultados')).not.toBeNull();
    nodo<HTMLButtonElement>('.sin-resultados button').click();
    await mostrar();
    expect(nodo('.grupo h2 span').textContent?.trim()).toBe('1 aplicación');
    expect(nodo('a.tarjeta[href^="/aplicaciones/"]').getAttribute('href')).toBe('/aplicaciones/analitica');
    expect(nodo('.inicio').textContent).not.toContain('Gobierno de Procesos');
  });

  it('mantiene el gobierno y la bienvenida al cambiar los permisos de sus aplicaciones', async () => {
    const tablero = aplicacion('dashboard-analitico-optimizado', 'Indicadores');
    const pronostico = aplicacion('pronostico-de-la-demanda', 'Pronóstico');
    const productos = gobierno('productos-de-datos', 'Productos', [tablero, pronostico]);
    arbol.set([gobierno('datos', 'Datos', [productos])]);
    await mostrar();
    const mensaje = nodo('.texto-bienvenida p').textContent;
    expect(nodo('.texto-bienvenida a').textContent).toContain('Ver 2 aplicaciones');
    expect(nodo('.card-gobierno').getAttribute('href')).toBe('/catalogo/datos');
    expect(nodo('.card-gobierno h2').textContent).toBe('Datos');
    arbol.set([gobierno('datos', 'Datos', [{ ...productos, hijos: [tablero] }])]);
    await mostrar();
    expect(nodo('.texto-bienvenida p').textContent).toBe(mensaje);
    expect(nodo('.texto-bienvenida a').textContent).toContain('Ver 1 aplicación');
    expect(nodo('.card-gobierno').getAttribute('href')).toBe('/aplicaciones/' + tablero.id);
    expect(nodo('.card-gobierno h2').textContent).toBe('Datos');
  });

  it('conserva el nombre del subcatálogo aunque tenga un único destino', async () => {
    const base = gobierno('base-de-conocimientos', 'Biblioteca', [aplicacion('base', 'Documentación')]);
    arbol.set([gobierno('datos', 'Datos', [base])]);
    await mostrar('datos');
    expect(nodo('.tarjeta').getAttribute('href')).toBe('/aplicaciones/base');
    expect(nodo('.tarjeta h2').textContent).toBe(base.etiqueta);
    arbol.set([gobierno('datos', 'Datos', [{ ...base, hijos: [...base.hijos, aplicacion('otro')] }])]);
    await mostrar('datos');
    expect(nodo('.tarjeta').getAttribute('href')).toBe('/catalogo/base-de-conocimientos');
    expect(nodo('.tarjeta h2').textContent).toBe('Biblioteca');
  });

  it('sigue el orden recibido aunque Productos sea raíz y dos grupos tengan el mismo nombre', async () => {
    const productos = gobierno('productos-de-datos', datos.etiqueta, [aplicacion('uno'), aplicacion('dos')]);
    const rutas = () =>
      Array.from(fixture.nativeElement.querySelectorAll('.card-gobierno') as NodeListOf<HTMLAnchorElement>, (a) => a.getAttribute('href'));
    arbol.set([datos, productos, procesos]);
    await mostrar();
    expect(rutas()).toEqual(['/aplicaciones/analitica', '/catalogo/productos-de-datos', '/catalogo/procesos']);
    arbol.set([procesos, datos, productos]);
    await mostrar();
    expect(rutas()).toEqual(['/catalogo/procesos', '/aplicaciones/analitica', '/catalogo/productos-de-datos']);
    expect(refrescar).not.toHaveBeenCalled();
  });

  it('respeta el orden mixto de hijos y usa el padre inmediato al volver de un subfrente', async () => {
    arbol.set([
      gobierno('g', 'Grupo', [
        aplicacion('uno'),
        gobierno('f', 'Frente', [gobierno('sub', 'Nivel interior', [aplicacion('dos'), aplicacion('tres')])]),
        aplicacion('cuatro'),
      ]),
    ]);
    await mostrar('g');
    expect(nodo('.volver').getAttribute('href')).toBe('/');
    const tarjetas = Array.from(fixture.nativeElement.querySelectorAll('.tarjeta') as NodeListOf<HTMLAnchorElement>);
    expect(tarjetas.map((a) => a.getAttribute('href'))).toEqual(['/aplicaciones/uno', '/catalogo/f', '/aplicaciones/cuatro']);
    await mostrar('sub');
    expect(nodo('h1').textContent).toBe('Nivel interior');
    expect(nodo('.volver').getAttribute('href')).toBe('/catalogo/f');
    expect(nodo('.volver').textContent).toContain('Volver a Frente');
    expect(fixture.nativeElement.querySelectorAll('.tarjeta').length).toBe(2);
    expect(refrescar).not.toHaveBeenCalled();
  });

  it('agrupa todas las aplicaciones por gobierno sin duplicar subfrentes', async () => {
    fixture.componentRef.setInput('todas', true);
    await mostrar();
    expect(nodo('h1').textContent).toBe('Todas las aplicaciones');
    expect(fixture.nativeElement.querySelectorAll('.grupo').length).toBe(2);
    expect(fixture.nativeElement.querySelectorAll('.tarjeta').length).toBe(3);
    expect(nodo('.grupo a').getAttribute('href')).toBe('/aplicaciones/planeacion');
    expect(nodo('app-bienvenida-inicio')).toBeNull();
    expect(refrescar).not.toHaveBeenCalled();
  });

  it('busca en el nombre, la descripción y los ancestros, sin tildes ni dependencia del orden de las palabras', async () => {
    await mostrar();
    const campo = await buscar('PLANEACION herramienta gestion');
    expect(nodo('.resultados').textContent).toContain('1 resultado');
    expect(nodo('.tarjeta p').textContent).toContain('Gobierno de Procesos / Frentes de gestión');
    expect(nodo('app-bienvenida-inicio')).toBeNull();
    const navegar = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    campo.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(navegar).toHaveBeenCalledWith('/aplicaciones/planeacion');
    await buscar('procesos');
    expect(nodo('.resultados').textContent).toContain('2 resultados');
    campo.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(navegar).toHaveBeenCalledTimes(1);
    expect(refrescar).not.toHaveBeenCalled();
  });

  it('limita la búsqueda al catálogo y no quita el foco si no hay coincidencias', async () => {
    await mostrar('procesos');
    const campo = await buscar('analitica');
    expect(nodo('.sin-resultados').textContent).toContain('No encontramos esa aplicación');
    expect(document.activeElement).toBe(campo);
    nodo('.sin-resultados button').click();
    fixture.detectChanges();
    expect(campo.value).toBe('');
    expect(document.activeElement).toBe(campo);
    await buscar('planeacion');
    await mostrar('datos');
    expect(campo.value).toBe('');
    expect(nodo('.tarjeta').getAttribute('href')).toBe('/aplicaciones/analitica');
    expect(refrescar).not.toHaveBeenCalled();
  });

  it('retirar el contexto muestra el estado compartido y permite recuperar Inicio', async () => {
    await mostrar('frentes');
    arbol.set([datos]);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.componentInstance.contexto()).toBeUndefined();
    expect(nodo('app-estado-contenido').textContent).toContain('Este espacio no está disponible');
    expect(nodo('app-bienvenida-inicio')).toBeNull();
    expect(nodo('.tarjeta')).toBeNull();
    const navegar = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    nodo<HTMLButtonElement>('app-estado-contenido button').click();
    expect(navegar).toHaveBeenCalledWith('/');
  });

  it('una ruta de MF o id desconocido no se interpreta como gobierno ni filtra datos de otro contexto', async () => {
    for (const id of ['planeacion', 'inexistente', 'constructor']) {
      await mostrar(id);
      expect(nodo('app-estado-contenido').textContent).toContain('Este espacio no está disponible');
      expect(nodo('.card-gobierno')).toBeNull();
    }
  });

  it('enfoca la vista al cambiar de contexto sin robar foco al actualizar el mismo catálogo', async () => {
    await mostrar();
    expect(document.activeElement).toBe(nodo('h1'));
    await mostrar('frentes');
    expect(document.activeElement).toBe(nodo('h1'));
    nodo('.tarjeta').focus();
    arbol.set(structuredClone(arbol()));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.activeElement).toBe(nodo('.tarjeta'));
  });

  it('oculta la bienvenida durante el error y el reintento hasta tener aplicaciones disponibles', async () => {
    listo.set(false);
    error.set(true);
    await mostrar();
    expect(nodo('app-estado-contenido').textContent).toContain('No pudimos cargar las aplicaciones');
    expect(nodo('app-bienvenida-inicio')).toBeNull();
    expect(document.activeElement).toBe(nodo('h1'));
    nodo<HTMLButtonElement>('app-estado-contenido button').click();
    expect(refrescar).toHaveBeenCalledTimes(1);
    error.set(false);
    cargando.set(true);
    fixture.detectChanges();
    expect(nodo('app-estado-contenido')).toBeNull();
    expect(nodo('app-bienvenida-inicio')).toBeNull();
    expect(fixture.nativeElement.getAttribute('aria-busy')).toBe('true');
    cargando.set(false);
    listo.set(true);
    await mostrar();
    expect(nodo('app-estado-contenido')).toBeNull();
    expect(nodo('.card-gobierno')).not.toBeNull();
    expect(document.activeElement).toBe(nodo('h1'));
  });

  it('sustituye el catálogo sin accesos por un único mensaje, incluso en enlaces a gobiernos retirados', async () => {
    arbol.set([]);
    for (const id of [undefined, 'procesos']) {
      await mostrar(id);
      expect(nodo('app-bienvenida-inicio')).toBeNull();
      expect(nodo('h1').textContent).toBe('No tienes aplicaciones asignadas');
      expect(document.activeElement).toBe(nodo('h1'));
      expect(nodo('app-estado-contenido p').textContent).toContain('administrador de la plataforma');
      expect(nodo('button, a')).toBeNull();
    }
    expect(refrescar).not.toHaveBeenCalled();
    arbol.set([procesos]);
    await mostrar();
    expect(nodo('app-estado-contenido')).toBeNull();
    expect(nodo('.card-gobierno')).not.toBeNull();
    expect(document.activeElement).toBe(nodo('h1'));
  });
});
