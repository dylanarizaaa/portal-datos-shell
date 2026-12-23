import { TestBed } from '@angular/core/testing';

import { CatalogoMfService } from '../../microfrontends/catalogo/services/catalogo-mf.service';
import { ENDPOINTS_AUTENTICACION } from '../config/endpoints-autenticacion.config';
import { NAVEGACION_EXTERNA } from '../tokens/navegacion-externa.token';
import { CierreSesionService } from './cierre-sesion.service';
import { SesionShellService } from './sesion-shell.service';

describe('CierreSesionService', () => {
  let enviarPost: jasmine.Spy;
  let limpiar: jasmine.Spy;
  let limpiarSesion: jasmine.Spy;

  beforeEach(() => {
    enviarPost = jasmine.createSpy('enviarPost');
    limpiar = jasmine.createSpy('limpiar');
    limpiarSesion = jasmine.createSpy('limpiarSesion');
    TestBed.configureTestingModule({
      providers: [
        { provide: NAVEGACION_EXTERNA, useValue: { enviarPost } },
        { provide: CatalogoMfService, useValue: { limpiar } },
        { provide: SesionShellService, useValue: { limpiar: limpiarSesion } },
      ],
    });
  });
  it('envía un solo POST ante un doble clic y cancela las lecturas locales', () => {
    spyOn(performance, 'now').and.returnValue(0);
    const cierre = TestBed.inject(CierreSesionService);
    cierre.cerrar();
    cierre.cerrar();
    expect(enviarPost).toHaveBeenCalledOnceWith(ENDPOINTS_AUTENTICACION.cerrarSesion);
    expect(limpiar).toHaveBeenCalledTimes(1);
    expect(limpiarSesion).toHaveBeenCalledTimes(1);
    expect(enviarPost).toHaveBeenCalledBefore(limpiar);
  });
  it('permite volver a cerrar sesión si el navegador canceló la navegación después del envío', () => {
    const reloj = spyOn(performance, 'now').and.returnValue(0);
    const cierre = TestBed.inject(CierreSesionService);
    cierre.cerrar();
    reloj.and.returnValue(1000);
    cierre.cerrar();
    expect(enviarPost).toHaveBeenCalledTimes(2);
  });
  it('conserva el catálogo si el navegador rechaza la salida', () => {
    enviarPost.and.callFake(() => {
      throw new Error('Navegación rechazada');
    });
    expect(() => TestBed.inject(CierreSesionService).cerrar()).toThrowError('Navegación rechazada');
    expect(limpiar).not.toHaveBeenCalled();
    expect(limpiarSesion).not.toHaveBeenCalled();
    enviarPost.and.stub();
    TestBed.inject(CierreSesionService).cerrar();
    expect(enviarPost).toHaveBeenCalledTimes(2);
    expect(limpiarSesion).toHaveBeenCalledTimes(1);
  });
});
