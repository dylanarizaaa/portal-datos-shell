import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { NivelNotificacion } from '@inter/mf-contrato';
import { NotificacionesShellService } from '../../notificaciones/services/notificaciones-shell.service';
import { environment } from '../../../../environments/environment';
import { EstadoSesion } from '../enums/estado-sesion.enum';
import { SesionShellService } from './sesion-shell.service';

const URL_SESION = `${environment.apiBaseUrl}/shell/ObtenerSesionActual`;

describe('SesionShellService', () => {
  let servicio: SesionShellService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    servicio = TestBed.inject(SesionShellService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('comparte el GET del BFF y reutiliza el perfil confirmado aunque no tenga nombre ni correo', async () => {
    const perfil = { id: 'usuario-prueba', nombre: null, correo: null };
    const consulta = servicio.verificar();
    expect(servicio.verificar()).toBe(consulta);
    const solicitud = http.expectOne({ method: 'GET', url: URL_SESION });
    expect(solicitud.request.headers.has('Authorization')).toBeFalse();
    solicitud.flush({ exitoso: true, tipo: 1, datos: perfil });
    expect(await consulta).toBe(EstadoSesion.Activa);
    expect(servicio.perfil()).toEqual(perfil);
    expect(await servicio.verificar()).toBe(EstadoSesion.Activa);
  });

  it('descarta la bandeja y las notificaciones al invalidar la sesión', () => {
    const bandeja = TestBed.inject(NotificacionesShellService);
    bandeja.incorporar('planeacion', { id: 'tarea', nivel: NivelNotificacion.Exito, titulo: 'Tarea', texto: 'Lista' });
    bandeja.abrir();
    expect(bandeja.contador()).toBe(1);

    servicio.limpiar();

    expect(bandeja.abierta()).toBeFalse();
    expect(bandeja.registros()).toEqual([]);
    expect(bandeja.contador()).toBe(0);
  });

  it('distingue la sesión ausente de los errores de permisos y disponibilidad', async () => {
    for (const status of [401, 403, 503]) {
      const consulta = servicio.verificar();
      http.expectOne(URL_SESION).flush({ exitoso: false, datos: null }, { status, statusText: 'Error' });
      expect(await consulta).toBe(status === 401 ? EstadoSesion.SinSesion : EstadoSesion.Error);
      expect(servicio.perfil()).toBeNull();
    }
  });

  it('cancela la petición pendiente al cerrar sesión y permite verificar otra identidad', async () => {
    const anterior = servicio.verificar();
    const solicitud = http.expectOne(URL_SESION);
    servicio.limpiar();
    expect(solicitud.cancelled).toBeTrue();
    const nueva = servicio.verificar();
    http.expectOne(URL_SESION).flush({ exitoso: true, datos: { id: 'otro', nombre: 'Otro usuario', correo: null } });
    expect(await anterior).toBe(EstadoSesion.SinSesion);
    expect(await nueva).toBe(EstadoSesion.Activa);
    expect(servicio.perfil()?.id).toBe('otro');
  });
});
