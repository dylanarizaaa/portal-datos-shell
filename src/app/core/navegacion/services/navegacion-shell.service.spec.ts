import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { signal } from '@angular/core';
import { EstadoNavegacion } from '@inter/mf-contrato';

import { CatalogoMfService } from '../../microfrontends/catalogo/services/catalogo-mf.service';
import type { DefinicionMf } from '../../microfrontends/models/definicion-mf.model';
import { NavegacionShellService } from './navegacion-shell.service';

const definicion: DefinicionMf = {
  id: 'planeacion',
  etiqueta: 'Planeación',
  activo: true,
  rutaBase: '/aplicaciones/planeacion',
  url: 'https://remotos.example/remoteEntry.json',
};

describe('NavegacionShellService', () => {
  let servicio: NavegacionShellService;
  let router: Router;
  let urlActual: string;
  let listo: ReturnType<typeof signal<boolean>>;
  let obtenerMf: jasmine.Spy<(id: string) => DefinicionMf | undefined>;
  let cargar: jasmine.Spy<() => Promise<void>>;
  let navegar: jasmine.Spy<Router['navigateByUrl']>;

  beforeEach(() => {
    listo = signal(true);
    obtenerMf = jasmine.createSpy<(id: string) => DefinicionMf | undefined>('obtenerMf').and.returnValue(definicion);
    cargar = jasmine.createSpy<() => Promise<void>>('cargar').and.resolveTo(undefined);
    const catalogo = {
      cargar,
      listo: listo.asReadonly(),
      obtenerMf,
    } satisfies Pick<CatalogoMfService, 'cargar' | 'listo' | 'obtenerMf'>;
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: CatalogoMfService, useValue: catalogo }],
    });
    router = TestBed.inject(Router);
    urlActual = '/';
    spyOnProperty(router, 'url', 'get').and.callFake(() => urlActual);
    navegar = spyOn(router, 'navigateByUrl').and.callFake(async (destino) => {
      urlActual = typeof destino === 'string' ? destino : router.serializeUrl(destino);
      return true;
    });
    servicio = TestBed.inject(NavegacionShellService);
  });

  it('conserva consulta y fragmento e informa la URL efectiva al completar', async () => {
    expect(await servicio.navegarDentro(definicion.rutaBase, 'bandeja?estado=pendiente#resumen')).toEqual({
      estado: EstadoNavegacion.Completada,
      rutaFinal: '/aplicaciones/planeacion/bandeja?estado=pendiente#resumen',
    });
    expect(navegar).toHaveBeenCalledTimes(1);
  });

  it('devuelve SinCambios con rutaFinal sin repetir la navegación vigente', async () => {
    urlActual = '/aplicaciones/planeacion/bandeja';
    expect(await servicio.navegarDentro(definicion.rutaBase, 'bandeja')).toEqual({
      estado: EstadoNavegacion.SinCambios,
      rutaFinal: urlActual,
    });
    expect(navegar).not.toHaveBeenCalled();
  });

  it('rechaza una ruta externa antes de llamar al router', async () => {
    expect(await servicio.navegarDentro(definicion.rutaBase, 'https://example.com')).toEqual({
      estado: EstadoNavegacion.Invalida,
    });
    expect(navegar).not.toHaveBeenCalled();
  });

  it('distingue cancelación del router y fallo de navegación', async () => {
    navegar.and.resolveTo(false);
    expect(await servicio.navegarDentro(definicion.rutaBase, 'bandeja')).toEqual({
      estado: EstadoNavegacion.Cancelada,
    });
    navegar.and.rejectWith(new Error('Falló el router'));
    expect(await servicio.navegarDentro(definicion.rutaBase, 'historial')).toEqual({
      estado: EstadoNavegacion.Fallida,
    });
  });

  it('contempla un fallo al interpretar la URL sin rechazar al consumidor', async () => {
    spyOn(router, 'parseUrl').and.callFake(() => {
      throw new Error('URL inválida');
    });
    expect(await servicio.navegarDentro(definicion.rutaBase, 'bandeja')).toEqual({
      estado: EstadoNavegacion.Fallida,
    });
    expect(navegar).not.toHaveBeenCalled();
  });

  it('usa el catálogo cargado para entrar a un MF activo', async () => {
    expect(await servicio.navegarAMf('planeacion', 'historial')).toEqual({
      estado: EstadoNavegacion.Completada,
      rutaFinal: '/aplicaciones/planeacion/historial',
    });
    expect(cargar).not.toHaveBeenCalled();
    expect(obtenerMf).toHaveBeenCalledWith('planeacion');
  });

  it('distingue menú no disponible, aplicación desconocida y aplicación deshabilitada', async () => {
    listo.set(false);
    expect(await servicio.navegarAMf('planeacion', '')).toEqual({
      estado: EstadoNavegacion.Fallida,
    });
    listo.set(true);
    obtenerMf.and.returnValue(undefined);
    expect(await servicio.navegarAMf('desconocido', '')).toEqual({
      estado: EstadoNavegacion.Invalida,
    });
    obtenerMf.and.returnValue({ ...definicion, activo: false });
    expect(await servicio.navegarAMf('planeacion', '')).toEqual({
      estado: EstadoNavegacion.Cancelada,
    });
    expect(navegar).not.toHaveBeenCalled();
    expect(cargar).not.toHaveBeenCalled();
  });
});
