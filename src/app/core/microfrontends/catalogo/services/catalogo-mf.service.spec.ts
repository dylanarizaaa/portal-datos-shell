import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, convertToParamMap, provideRouter, Router, RouterStateSnapshot } from '@angular/router';

import { environment } from '../../../../../environments/environment';
import { CargaShellService } from '../../../carga/services/carga-shell.service';
import { TipoEntradaCatalogo } from '../enums/tipo-entrada-catalogo.enum';
import { accesoMfGuard } from '../guards/acceso-mf.guard';
import type { CatalogoMf, EntradaMicrofrontend } from '../models/catalogo-mf.model';
import { CatalogoMfService } from './catalogo-mf.service';

const URL_CATALOGO = `${environment.apiBaseUrl}/shell/ObtenerMenuAutorizado`;

/** Genera una aplicación con disponibilidad configurable para probar el filtrado del catálogo. */
function remoto(id: string, activo = true): EntradaMicrofrontend {
  return {
    id,
    tipo: TipoEntradaCatalogo.Microfrontend,
    etiqueta: id,
    descripcion: 'Aplicación del portal.',
    icono: 'file',
    activo,
    url: '/mf/' + id + '/remoteEntry.json',
  };
}

/** Agrupa las entradas del escenario bajo un nodo que permite comprobar la disponibilidad heredada. */
function gobierno(hijos: CatalogoMf['hijos'], id = 'procesos', activo = true): CatalogoMf {
  return {
    id,
    tipo: TipoEntradaCatalogo.Catalogo,
    etiqueta: id,
    descripcion: 'Agrupación de aplicaciones.',
    icono: 'network',
    activo,
    hijos,
  };
}

/** Envuelve el árbol en una respuesta satisfactoria del BFF, incluso cuando carece de gobiernos. */
function respuesta(gobiernos: readonly CatalogoMf[]) {
  return { exitoso: true, datos: { gobiernos } };
}

describe('CatalogoMfService', () => {
  let servicio: CatalogoMfService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    servicio = TestBed.inject(CatalogoMfService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('consulta la API una vez, comparte la carga y reutiliza el catálogo durante la sesión', async () => {
    const cargaGlobal = TestBed.inject(CargaShellService);
    const primera = servicio.cargar();
    expect(servicio.cargar()).toBe(primera);
    expect(servicio.refrescar()).toBe(primera);
    expect(servicio.cargando()).toBe(true);
    expect(cargaGlobal.total()).toBe(1);
    expect(servicio.listo()).toBe(false);

    const solicitud = http.expectOne(URL_CATALOGO);
    expect(solicitud.request.method).toBe('GET');
    solicitud.flush(respuesta([gobierno([remoto('planeacion')])]));
    await primera;

    expect(servicio.listo()).toBe(true);
    expect(servicio.cargando()).toBe(false);
    expect(cargaGlobal.activa()).toBe(false);
    expect(servicio.error()).toBe(false);
    await servicio.cargar();
    http.expectNone(() => true);
  });

  it('refresca el menú ya cargado y agrupa las solicitudes concurrentes', async () => {
    const carga = servicio.cargar();
    http.expectOne(URL_CATALOGO).flush(respuesta([gobierno([remoto('anterior')])]));
    await carga;

    const refresco = servicio.refrescar();
    expect(servicio.cargar()).toBe(refresco);
    expect(servicio.refrescar()).toBe(refresco);
    expect(servicio.cargando()).toBe(true);
    expect(servicio.listo()).toBe(true);
    expect(servicio.obtenerMf('anterior')).toBeDefined();

    http.expectOne(URL_CATALOGO).flush(respuesta([gobierno([remoto('vigente')])]));
    await refresco;
    expect(servicio.obtenerMf('anterior')).toBeUndefined();
    expect(servicio.obtenerMf('vigente')).toBeDefined();
    expect(servicio.cargando()).toBe(false);
  });

  it('el guard espera el refresco en curso antes de decidir si una aplicación sigue autorizada', async () => {
    const carga = servicio.cargar();
    http.expectOne(URL_CATALOGO).flush(respuesta([gobierno([remoto('anterior')])]));
    await carga;

    const refresco = servicio.refrescar();
    const acceso = (mfId: string) =>
      TestBed.runInInjectionContext(() =>
        accesoMfGuard({ paramMap: convertToParamMap({ mfId }) } as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
      );
    const anterior = acceso('anterior');
    const nueva = acceso('nueva');
    http.expectOne(URL_CATALOGO).flush(respuesta([gobierno([remoto('nueva')])]));
    await refresco;
    expect((await anterior).toString()).toBe('/aplicacion-no-disponible');
    expect(await nueva).toBeTrue();
  });

  it('conserva el orden de la API en agrupaciones y aplicaciones, sin ordenar por código', async () => {
    const carga = servicio.cargar();
    http.expectOne(URL_CATALOGO).flush(respuesta([gobierno([remoto('zeta'), remoto('alfa')], 'datos'), gobierno([remoto('planeacion')])]));
    await carga;
    expect(servicio.arbol().map((nodo) => nodo.id)).toEqual(['datos', 'procesos']);
    expect(servicio.arbol()[0]!.hijos.map((nodo) => nodo.id)).toEqual(['zeta', 'alfa']);
  });

  it('filtra disponibilidad heredada y mantiene definiciones inactivas sin mutar la respuesta', async () => {
    const carga = servicio.cargar();
    const original = gobierno([
      remoto('visible'),
      remoto('inactivo', false),
      gobierno([gobierno([remoto('heredado')], 'subgrupo-activo')], 'grupo-inactivo', false),
      gobierno([remoto('hoja-inactiva', false)], 'grupo-vacio'),
    ]);
    http.expectOne(URL_CATALOGO).flush(respuesta([original]));
    await carga;

    expect(servicio.arbol()[0]!.hijos.map((nodo) => nodo.id)).toEqual(['visible']);
    expect(servicio.obtenerMf('visible')?.activo).toBe(true);
    expect(servicio.obtenerMf('heredado')?.activo).toBe(false);
    expect(servicio.obtenerMf('inactivo')?.activo).toBe(false);
    expect(servicio.obtenerMf('desconocido')).toBeUndefined();
    expect(servicio.obtenerMf('visible')?.rutaBase).toBe('/aplicaciones/visible');
    expect(servicio.obtenerMf('visible')?.url).toBe(new URL('/mf/visible/remoteEntry.json', document.baseURI).href);
    expect(original.hijos.length).toBe(4);
    expect(original.hijos[2]!.activo).toBe(false);
  });

  for (const status of [403, 503]) {
    it(`retira el catálogo ante un refresco HTTP ${status} y permite reintentar sin archivos alternativos`, async () => {
      const carga = servicio.cargar();
      http.expectOne(URL_CATALOGO).flush(respuesta([gobierno([remoto('planeacion')])]));
      await carga;

      const refresco = servicio.refrescar();
      http.expectOne(URL_CATALOGO).flush('Error', { status, statusText: 'Fallo de API' });
      expect(await refresco).toBeUndefined();
      expect(servicio.listo()).toBe(false);
      expect(servicio.cargando()).toBe(false);
      expect(servicio.error()).toBe(true);
      expect(servicio.arbol()).toEqual([]);
      expect(servicio.obtenerMf('planeacion')).toBeUndefined();
      http.expectNone(() => true);

      await servicio.cargar();
      http.expectNone(URL_CATALOGO);
      const reintento = servicio.refrescar();
      expect(servicio.error()).toBe(false);
      http.expectOne(URL_CATALOGO).flush(respuesta([gobierno([remoto('vigente')])]));
      await reintento;
      expect(servicio.listo()).toBe(true);
      expect(servicio.error()).toBe(false);
      expect(servicio.obtenerMf('vigente')).toBeDefined();
    });
  }

  it('retira los datos anteriores cuando la API informa un resultado fallido', async () => {
    const carga = servicio.cargar();
    http.expectOne(URL_CATALOGO).flush(respuesta([gobierno([remoto('planeacion')])]));
    await carga;

    const refresco = servicio.refrescar();
    http.expectOne(URL_CATALOGO).flush({ exitoso: false, datos: null });
    await refresco;
    expect(servicio.listo()).toBe(false);
    expect(servicio.error()).toBe(true);
    expect(servicio.arbol()).toEqual([]);
    expect(servicio.obtenerMf('planeacion')).toBeUndefined();
  });

  it('distingue una respuesta incompleta de una lista de gobiernos vacía', async () => {
    const carga = servicio.cargar();
    http.expectOne(URL_CATALOGO).flush({ exitoso: true, datos: {} });
    await carga;
    expect(servicio.listo()).toBeFalse();
    expect(servicio.error()).toBeTrue();
  });

  it('consume el árbol del backend sin rechazar propiedades adicionales', async () => {
    const carga = servicio.cargar();
    http.expectOne(URL_CATALOGO).flush({
      exitoso: true,
      datos: {
        gobiernos: [{ ...gobierno([remoto('planeacion')]), informacionAdicional: 'metadatos del backend' }],
        total: 1,
      },
    });
    await carga;
    expect(servicio.listo()).toBe(true);
    expect(servicio.error()).toBe(false);
    expect(servicio.obtenerMf('planeacion')?.activo).toBe(true);
  });

  it('acepta un 200 autorizado sin aplicaciones y retira las definiciones anteriores', async () => {
    const carga = servicio.cargar();
    http.expectOne(URL_CATALOGO).flush(respuesta([gobierno([remoto('anterior')])]));
    await carga;
    const refresco = servicio.refrescar();
    http.expectOne(URL_CATALOGO).flush(respuesta([]));
    await refresco;
    expect(servicio.listo()).toBe(true);
    expect(servicio.error()).toBe(false);
    expect(servicio.arbol()).toEqual([]);
    expect(servicio.obtenerMf('anterior')).toBeUndefined();
  });

  it('cancela la petición anterior sin alterar una carga nueva', async () => {
    const anterior = servicio.cargar();
    const solicitudAnterior = http.expectOne(URL_CATALOGO);
    servicio.limpiar();
    expect(solicitudAnterior.cancelled).toBe(true);
    expect(servicio.listo()).toBe(false);
    expect(servicio.cargando()).toBe(false);
    expect(servicio.error()).toBe(false);
    expect(servicio.arbol()).toEqual([]);

    const nueva = servicio.cargar();
    const solicitudNueva = http.expectOne(URL_CATALOGO);
    expect(nueva).not.toBe(anterior);
    await anterior;
    expect(servicio.cargando()).toBe(true);
    expect(servicio.listo()).toBe(false);
    expect(servicio.obtenerMf('sesion-anterior')).toBeUndefined();
    expect(servicio.cargar()).toBe(nueva);

    solicitudNueva.flush(respuesta([gobierno([remoto('sesion-nueva')])]));
    await nueva;
    expect(servicio.listo()).toBe(true);
    expect(servicio.obtenerMf('sesion-nueva')).toBeDefined();
    expect(servicio.obtenerMf('sesion-anterior')).toBeUndefined();

    servicio.limpiar();
    expect(servicio.obtenerMf('sesion-nueva')).toBeUndefined();
    expect(servicio.arbol()).toEqual([]);
    expect(servicio.listo()).toBe(false);
  });

  for (const tipo of ['exitosa', 'fallida'] as const) {
    it(`ignora una respuesta ${tipo} entregada justo antes de limpiar, mientras arranca la carga nueva`, async () => {
      const navegar = spyOn(TestBed.inject(Router), 'navigateByUrl').and.callThrough();
      const anterior = servicio.cargar();
      const solicitudAnterior = http.expectOne(URL_CATALOGO);
      if (tipo === 'exitosa') {
        solicitudAnterior.flush(respuesta([gobierno([remoto('sesion-anterior')])]));
      } else {
        solicitudAnterior.flush('Sesión vencida', { status: 401, statusText: 'Unauthorized' });
      }
      servicio.limpiar();
      const nueva = servicio.cargar();
      const solicitudNueva = http.expectOne(URL_CATALOGO);

      await anterior;
      expect(navegar).not.toHaveBeenCalled();
      expect(servicio.arbol()).toEqual([]);
      expect(servicio.error()).toBe(false);
      expect(servicio.cargando()).toBe(true);

      solicitudNueva.flush(respuesta([gobierno([remoto('sesion-nueva')])]));
      await nueva;
      expect(servicio.obtenerMf('sesion-nueva')).toBeDefined();
      expect(servicio.listo()).toBe(true);
      expect(servicio.error()).toBe(false);
      expect(servicio.cargando()).toBe(false);
    });
  }
});
