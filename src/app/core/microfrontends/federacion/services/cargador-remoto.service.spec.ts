import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { MODULO_EXPUESTO, type ModuloMicrofrontend } from '@inter/mf-contrato';

import type { DefinicionMf } from '../../models/definicion-mf.model';
import type { AccesoRemotoFederacion, RuntimeFederacion } from '../models/runtime-federacion.model';
import { FEDERACION } from '../tokens/federacion.token';
import { CargadorRemotoService } from './cargador-remoto.service';

const definicion: DefinicionMf = {
  id: 'planeacion',
  etiqueta: 'Planeación',
  activo: true,
  rutaBase: '/aplicaciones/planeacion',
  url: 'https://remotos.example/planeacion/remoteEntry.json',
};
const modulo: ModuloMicrofrontend = {
  montar: async () => ({ actualizar: () => undefined, desmontar: () => undefined }),
};

describe('CargadorRemotoService', () => {
  let servicio: CargadorRemotoService;
  let inicializar: jasmine.Spy<RuntimeFederacion['initRemoteEntry']>;
  let cargarModulo: jasmine.Spy<(nombre: string, entrada: string) => Promise<unknown>>;
  let acceso: AccesoRemotoFederacion;
  let remotos: ReturnType<AccesoRemotoFederacion['adapters']['remoteInfoRepo']['getAll']>;

  beforeEach(() => {
    remotos = { planeacion: { scopeUrl: 'https://remotos.example/planeacion', exposes: [] } };
    cargarModulo = jasmine.createSpy<(nombre: string, entrada: string) => Promise<unknown>>('cargarModulo').and.resolveTo(modulo);
    acceso = {
      adapters: { remoteInfoRepo: { getAll: () => remotos } },
      loadRemoteModule: async <T = unknown>(nombre: string, entrada: string): Promise<T> => (await cargarModulo(nombre, entrada)) as T,
    };
    inicializar = jasmine.createSpy<RuntimeFederacion['initRemoteEntry']>('inicializar').and.resolveTo(acceso);
    TestBed.configureTestingModule({
      providers: [
        { provide: DOCUMENT, useValue: { baseURI: 'https://shell.example/portal/' } },
        {
          provide: FEDERACION,
          useValue: { ...acceso, initRemoteEntry: inicializar } satisfies RuntimeFederacion,
        },
      ],
    });
    servicio = TestBed.inject(CargadorRemotoService);
  });

  it('comparte la descarga y usa el nombre registrado y la entrada pública del contrato', async () => {
    const primera = servicio.cargar(definicion);
    const segunda = servicio.cargar(definicion);
    expect(primera).toBe(segunda);
    expect(await primera).toBe(modulo);
    expect(inicializar).toHaveBeenCalledOnceWith(definicion.url);
    expect(cargarModulo).toHaveBeenCalledOnceWith(definicion.id, MODULO_EXPUESTO);
    expect(servicio.cargar(definicion)).toBe(primera);
    expect(typeof modulo.montar).toBe('function');
  });

  it('carga un nombre federado distinto del ID del catálogo desde el origen del manifiesto', async () => {
    remotos = {
      planeacion: { scopeUrl: 'https://otro.example/planeacion', exposes: [] },
      'conecta-portal-datos-administracion': { scopeUrl: 'http://127.0.0.1:4313/', exposes: [] },
    };
    expect(await servicio.cargar({ ...definicion, url: 'http://127.0.0.1:4313/remoteEntry.json' })).toBe(modulo);
    expect(cargarModulo).toHaveBeenCalledOnceWith('conecta-portal-datos-administracion', MODULO_EXPUESTO);
  });

  for (const [url, scopeUrl] of [
    ['/mf/login/remoteEntry.json', 'https://shell.example/mf/login'],
    ['mf/login/remoteEntry.json', 'https://shell.example/portal/mf/login'],
  ] as const) {
    it(`resuelve el manifiesto relativo ${url} contra la base del Shell`, async () => {
      remotos = { 'conecta-portal-datos-login': { scopeUrl, exposes: [] } };
      expect(await servicio.cargar({ ...definicion, id: 'conecta-portal-datos-login', url })).toBe(modulo);
      expect(cargarModulo).toHaveBeenCalledOnceWith('conecta-portal-datos-login', MODULO_EXPUESTO);
    });
  }

  it('rechaza un registro ausente y permite reintentar sin usar el ID como nombre alternativo', async () => {
    remotos = { planeacion: { scopeUrl: 'https://otro.example/planeacion', exposes: [] } };
    await expectAsync(servicio.cargar(definicion)).toBeRejectedWithError('El runtime no registró un remoto para la URL: ' + definicion.url);
    expect(cargarModulo).not.toHaveBeenCalled();
    remotos = { 'nombre-publicado': { scopeUrl: 'https://remotos.example/planeacion', exposes: [] } };
    expect(await servicio.cargar(definicion)).toBe(modulo);
    expect(cargarModulo).toHaveBeenCalledOnceWith('nombre-publicado', MODULO_EXPUESTO);
    expect(inicializar).toHaveBeenCalledTimes(2);
  });

  it('permite reintentar cuando falla la inicialización remota', async () => {
    const error = new Error('El servidor remoto no responde');
    inicializar.and.rejectWith(error);
    await expectAsync(servicio.cargar(definicion)).toBeRejectedWith(jasmine.is(error));
    expect(cargarModulo).not.toHaveBeenCalled();
    inicializar.and.resolveTo(acceso);
    expect(await servicio.cargar(definicion)).toBe(modulo);
    expect(inicializar).toHaveBeenCalledTimes(2);
  });

  it('rechaza una exportación inválida y no la conserva en caché', async () => {
    cargarModulo.and.resolveTo({ componente: true });
    await expectAsync(servicio.cargar(definicion)).toBeRejectedWithError(/montaje válido/);
    cargarModulo.and.resolveTo(modulo);
    expect(await servicio.cargar(definicion)).toBe(modulo);
    expect(cargarModulo).toHaveBeenCalledTimes(2);
  });

  it('conserva el fallo de importación y vuelve a permitir la carga', async () => {
    const error = new Error('No se pudo importar el módulo');
    cargarModulo.and.rejectWith(error);
    await expectAsync(servicio.cargar(definicion)).toBeRejectedWith(jasmine.is(error));
    cargarModulo.and.resolveTo(modulo);
    expect(await servicio.cargar(definicion)).toBe(modulo);
    expect(inicializar).toHaveBeenCalledTimes(2);
  });

  it('distingue las entregas con URL diferente', async () => {
    await servicio.cargar(definicion);
    remotos = { 'planeacion-v2': { scopeUrl: 'https://remotos.example/v2', exposes: [] } };
    await servicio.cargar({ ...definicion, url: 'https://remotos.example/v2/remoteEntry.json' });
    expect(inicializar).toHaveBeenCalledTimes(2);
    expect(cargarModulo.calls.mostRecent().args).toEqual(['planeacion-v2', MODULO_EXPUESTO]);
  });
});
