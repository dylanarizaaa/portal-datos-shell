import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ENDPOINTS_AUTENTICACION } from '../autenticacion/config/endpoints-autenticacion.config';
import { EstadoSesion } from '../autenticacion/enums/estado-sesion.enum';
import { SesionShellService } from '../autenticacion/services/sesion-shell.service';
import { ENDPOINTS_CATALOGO } from '../microfrontends/catalogo/config/endpoints-catalogo.config';
import { CatalogoMfService } from '../microfrontends/catalogo/services/catalogo-mf.service';
import { orquestacionLocal } from './orquestacion-local.interceptor';

describe('Orquestación de un MF local', () => {
  const mf = { id: 'reportes', etiqueta: 'Reportes', url: 'http://127.0.0.1:4312/remoteEntry.json' };
  let transporte: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([orquestacionLocal(mf)])), provideHttpClientTesting(), provideRouter([])],
    });
    transporte = TestBed.inject(HttpTestingController);
  });

  afterEach(() => transporte.verify());

  it('verifica la sesión y vuelve a cargar solo el remoto elegido sin consultar el BFF', async () => {
    const sesion = TestBed.inject(SesionShellService);
    const catalogo = TestBed.inject(CatalogoMfService);
    expect(await sesion.verificar()).toBe(EstadoSesion.Activa);
    expect(sesion.perfil()?.nombre).toBe('Desarrollo local');
    await catalogo.cargar();
    expect(catalogo.arbol().map((grupo) => grupo.etiqueta)).toEqual(['Desarrollo local']);
    expect(catalogo.obtenerMf(mf.id)).toEqual({ ...mf, activo: true, rutaBase: '/aplicaciones/reportes' });
    await catalogo.refrescar();
    expect(catalogo.arbol()[0]?.hijos.map((hijo) => hijo.id)).toEqual([mf.id]);
    expect(catalogo.obtenerMf('otra')).toBeUndefined();
  });

  it('deja pasar otras rutas y métodos, aunque coincida el nombre de la operación', () => {
    const http = TestBed.inject(HttpClient);
    const otroOrigen = '/otra-api/shell/ObtenerMenuAutorizado';
    const respuesta = { origen: 'servicio externo' };
    http.get(otroOrigen).subscribe((datos) => expect(datos).toEqual(respuesta));
    transporte.expectOne({ method: 'GET', url: otroOrigen }).flush(respuesta);
    for (const url of [ENDPOINTS_AUTENTICACION.obtenerSesionActual, ENDPOINTS_CATALOGO.obtenerMenuAutorizado]) {
      http.post(url, {}).subscribe((datos) => expect(datos).toEqual(respuesta));
      transporte.expectOne({ method: 'POST', url }).flush(respuesta);
    }
  });
});
