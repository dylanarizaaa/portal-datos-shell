import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  EstadoNavegacion,
  NivelNotificacion,
  ResultadoModal,
  TemaShell,
  TipoModal,
  type ContextoShell,
  type ModuloMicrofrontend,
  type Montaje,
  type ResultadoNavegacion,
  type ServiciosShell,
} from '@inter/mf-contrato';

import { CierreSesionService } from '../../../autenticacion/services/cierre-sesion.service';
import { CargaShellService } from '../../../carga/services/carga-shell.service';
import { MenuShellService } from '../../../menu/services/menu-shell.service';
import { ModalesShellService } from '../../../modales/services/modales-shell.service';
import { NavegacionShellService } from '../../../navegacion/services/navegacion-shell.service';
import { NotificacionesShellService } from '../../../notificaciones/services/notificaciones-shell.service';
import { TemaShellService } from '../../../tema/services/tema-shell.service';
import { TipoEntradaCatalogo } from '../../catalogo/enums/tipo-entrada-catalogo.enum';
import type { CatalogoMf } from '../../catalogo/models/catalogo-mf.model';
import { CatalogoMfService } from '../../catalogo/services/catalogo-mf.service';
import { CargadorRemotoService } from '../../federacion/services/cargador-remoto.service';
import type { DefinicionMf } from '../../models/definicion-mf.model';
import { EstadoActivacionMf } from '../enums/estado-activacion-mf.enum';
import { OrquestadorMfService } from './orquestador-mf.service';

/** Controla el orden de resolución sin depender del reloj ni de esperas reales. */
function diferida<T>() {
  let resolver!: (valor: T | PromiseLike<T>) => void;
  let rechazar!: (error: unknown) => void;
  const promesa = new Promise<T>((resolve, reject) => {
    resolver = resolve;
    rechazar = reject;
  });
  return { promesa, resolver, rechazar };
}

/** Permite verificar cuántas veces se actualiza y desmonta una misma instancia. */
function crearMontaje() {
  return {
    actualizar: jasmine.createSpy<(contexto: ContextoShell) => undefined>('actualizar').and.callFake(() => undefined),
    desmontar: jasmine.createSpy<() => void | Promise<void>>('desmontar').and.callFake(() => undefined),
  } satisfies Montaje;
}

/** Expone un menú mínimo y entrega de forma asíncrona el montaje que controla la prueba. */
function crearModulo(montaje: Montaje, etiqueta = 'Resumen') {
  return {
    menu: [{ etiqueta, ruta: '' }],
    montar: jasmine.createSpy<ModuloMicrofrontend['montar']>('montar').and.callFake(async () => montaje),
  } satisfies ModuloMicrofrontend;
}

describe('OrquestadorMfService', () => {
  let orquestador: OrquestadorMfService;
  let cerrarSesion: jasmine.Spy<CierreSesionService['cerrar']>;
  let carga: CargaShellService;
  let modales: ModalesShellService;
  let tema: TemaShellService;
  let notificaciones: NotificacionesShellService;
  let menu: MenuShellService;
  let contenedor: HTMLElement;
  const contenedores: HTMLElement[] = [];
  const definiciones = new Map<string, DefinicionMf>();
  const entregas = new Map<string, ModuloMicrofrontend>();

  const catalogo = {
    cargar: jasmine.createSpy<() => Promise<void>>('cargar').and.callFake(async () => undefined),
    listo: signal(true),
    error: signal(false),
    arbol: signal<readonly CatalogoMf[]>([]),
    obtenerMf: jasmine.createSpy<(id: string) => DefinicionMf | undefined>('obtenerMf').and.callFake((id) => definiciones.get(id)),
  } satisfies Pick<CatalogoMfService, 'cargar' | 'listo' | 'error' | 'arbol' | 'obtenerMf'>;

  const cargador = {
    cargar: jasmine.createSpy<(definicion: DefinicionMf) => Promise<ModuloMicrofrontend>>('cargar').and.callFake(async (definicion) => {
      const entrega = entregas.get(definicion.id);
      if (!entrega) throw new Error('No hay entrega de prueba.');
      return entrega;
    }),
  } satisfies Pick<CargadorRemotoService, 'cargar'>;

  const navegacion = {
    navegarDentro: jasmine
      .createSpy<(rutaBase: string, rutaInterna: string) => Promise<ResultadoNavegacion>>('navegarDentro')
      .and.callFake(async () => ({
        estado: EstadoNavegacion.Completada,
        rutaFinal: '/aplicaciones/primero/lista',
      })),
  } satisfies Pick<NavegacionShellService, 'navegarDentro'>;

  /** Conecta al documento un anfitrión independiente y lo registra para su limpieza al terminar la prueba. */
  function crearContenedor(): HTMLElement {
    const elemento = document.createElement('div');
    document.body.appendChild(elemento);
    contenedores.push(elemento);
    return elemento;
  }

  beforeEach(() => {
    cerrarSesion = jasmine.createSpy('cerrarSesion');
    definiciones.clear();
    entregas.clear();
    catalogo.cargar.calls.reset();
    catalogo.cargar.and.resolveTo(undefined);
    catalogo.obtenerMf.calls.reset();
    catalogo.listo.set(true);
    catalogo.error.set(false);
    cargador.cargar.calls.reset();
    cargador.cargar.and.callFake(async (definicion) => {
      const entrega = entregas.get(definicion.id);
      if (!entrega) throw new Error('No hay entrega de prueba.');
      return entrega;
    });
    navegacion.navegarDentro.calls.reset();
    navegacion.navegarDentro.and.resolveTo({
      estado: EstadoNavegacion.Completada,
      rutaFinal: '/aplicaciones/primero/lista',
    });
    for (const id of ['primero', 'segundo']) {
      definiciones.set(id, {
        id,
        etiqueta: id,
        activo: true,
        url: 'https://remotos.example/' + id + '/remoteEntry.json',
        rutaBase: '/aplicaciones/' + id,
      });
    }
    catalogo.arbol.set([
      {
        id: 'gobierno',
        tipo: TipoEntradaCatalogo.Catalogo,
        etiqueta: 'Gobierno',
        descripcion: 'Gobierno de prueba',
        icono: 'network',
        activo: true,
        hijos: ['primero', 'segundo'].map((id) => ({
          id,
          tipo: TipoEntradaCatalogo.Microfrontend,
          etiqueta: id,
          descripcion: 'Aplicación de prueba',
          icono: 'file',
          activo: true,
          url: '/mf/' + id + '/remoteEntry.json',
        })),
      },
    ]);
    document.documentElement.setAttribute('data-caos-theme', TemaShell.Oscuro);
    TestBed.configureTestingModule({
      providers: [
        { provide: CierreSesionService, useValue: { cerrar: cerrarSesion } },
        { provide: CatalogoMfService, useValue: catalogo },
        { provide: CargadorRemotoService, useValue: cargador },
        { provide: NavegacionShellService, useValue: navegacion },
      ],
    });
    orquestador = TestBed.inject(OrquestadorMfService);
    carga = TestBed.inject(CargaShellService);
    modales = TestBed.inject(ModalesShellService);
    tema = TestBed.inject(TemaShellService);
    notificaciones = TestBed.inject(NotificacionesShellService);
    menu = TestBed.inject(MenuShellService);
    contenedor = crearContenedor();
  });

  afterEach(async () => {
    for (const elemento of contenedores) {
      await orquestador.cerrar(elemento);
      elemento.remove();
    }
    contenedores.length = 0;

    TestBed.resetTestingModule();
  });

  /** Recupera los servicios del primer montaje para comprobar su vigencia después de cambiar de aplicación. */
  function serviciosEntregados(modulo: ReturnType<typeof crearModulo>): ServiciosShell {
    const llamada = modulo.montar.calls.allArgs()[0];
    if (!llamada) throw new Error('El módulo debe haberse montado.');
    return llamada[2];
  }

  it('valida el montaje y conserva la instancia al actualizar ruta y tema', async () => {
    const montaje = crearMontaje();
    const modulo = crearModulo(montaje);
    entregas.set('primero', modulo);

    await orquestador.sincronizar(definiciones.get('primero'), '/aplicaciones/primero', contenedor, TemaShell.Oscuro);
    expect(orquestador.estado()).toBe(EstadoActivacionMf.Activo);
    expect(carga.activa()).toBe(false);

    await orquestador.sincronizar(
      definiciones.get('primero'),
      '/aplicaciones/primero/lista?estado=pendiente#resumen',
      contenedor,
      TemaShell.Claro,
    );

    expect(modulo.montar).toHaveBeenCalledTimes(1);
    expect(montaje.actualizar).toHaveBeenCalledTimes(2);
    expect(montaje.actualizar.calls.mostRecent().args).toEqual([
      {
        mf: { id: 'primero' },
        rutaBase: '/aplicaciones/primero',
        rutaActual: '/aplicaciones/primero/lista?estado=pendiente#resumen',
        tema: TemaShell.Claro,
      },
    ]);
    expect(montaje.desmontar).not.toHaveBeenCalled();
  });

  it('conserva el contexto más reciente durante descarga y montaje', async () => {
    const descargaIniciada = diferida<void>();
    const descarga = diferida<ModuloMicrofrontend>();
    const montajeIniciado = diferida<void>();
    const montajePendiente = diferida<Montaje>();
    const montaje = crearMontaje();
    const modulo = crearModulo(montaje);
    modulo.montar.and.callFake(() => {
      montajeIniciado.resolver();
      return montajePendiente.promesa;
    });
    cargador.cargar.and.callFake(() => {
      descargaIniciada.resolver();
      return descarga.promesa;
    });

    const primero = orquestador.sincronizar(definiciones.get('primero'), '/aplicaciones/primero', contenedor, TemaShell.Oscuro);
    await descargaIniciada.promesa;
    const duranteDescarga = orquestador.sincronizar(
      definiciones.get('primero'),
      '/aplicaciones/primero/descarga',
      contenedor,
      TemaShell.Claro,
    );
    descarga.resolver(modulo);
    await montajeIniciado.promesa;
    expect(modulo.montar.calls.allArgs()[0]?.[1].rutaActual).toBe('/aplicaciones/primero/descarga');

    const duranteMontaje = orquestador.sincronizar(
      definiciones.get('primero'),
      '/aplicaciones/primero/final?x=1#detalle',
      contenedor,
      TemaShell.Oscuro,
    );
    montajePendiente.resolver(montaje);
    await Promise.all([primero, duranteDescarga, duranteMontaje]);

    expect(montaje.actualizar).toHaveBeenCalledTimes(1);
    expect(montaje.actualizar.calls.allArgs()[0]?.[0].rutaActual).toBe('/aplicaciones/primero/final?x=1#detalle');
    expect(montaje.actualizar.calls.allArgs()[0]?.[0].tema).toBe(TemaShell.Oscuro);
  });

  for (const caso of ['inexistente', 'deshabilitada']) {
    it(`no descarga una aplicación ${caso}`, async () => {
      const definicion = definiciones.get('primero');
      if (!definicion) throw new Error('Falta la definición.');
      if (caso === 'inexistente') definiciones.delete('primero');
      else definiciones.set('primero', { ...definicion, activo: false });

      await orquestador.sincronizar(definiciones.get('primero'), '/aplicaciones/primero', contenedor, TemaShell.Oscuro);

      expect(orquestador.estado()).toBe(EstadoActivacionMf.NoDisponible);
      expect(cargador.cargar).not.toHaveBeenCalled();
      expect(contenedor.childElementCount).toBe(0);
      expect(carga.activa()).toBe(false);
    });
  }

  it('monta un remoto público sin consultar ni esperar el catálogo de negocio', async () => {
    catalogo.listo.set(false);
    catalogo.error.set(true);
    const montaje = crearMontaje();
    const modulo: ModuloMicrofrontend = { montar: jasmine.createSpy('montar').and.callFake(async () => montaje) };
    entregas.set('conecta-portal-datos-login', modulo);
    await orquestador.sincronizar(
      {
        id: 'conecta-portal-datos-login',
        etiqueta: 'Ingreso',
        activo: true,
        url: 'https://acceso.example/remoteEntry.json',
        rutaBase: '/ingresar',
      },
      '/ingresar',
      contenedor,
      TemaShell.Claro,
    );
    expect(orquestador.estado()).toBe(EstadoActivacionMf.Activo);
    expect(catalogo.cargar).not.toHaveBeenCalled();
    expect(catalogo.obtenerMf).not.toHaveBeenCalled();
    expect(montaje.actualizar).toHaveBeenCalledWith({
      mf: { id: 'conecta-portal-datos-login' },
      rutaBase: '/ingresar',
      rutaActual: '/ingresar',
      tema: TemaShell.Claro,
    });
  });

  it('sustituye una entrega si cambia su URL aunque conserve ID y contenedor', async () => {
    const anterior = crearMontaje();
    const nuevo = crearMontaje();
    entregas.set('primero', crearModulo(anterior));
    const definicion = definiciones.get('primero');
    if (!definicion) throw new Error('Falta la definición.');
    await orquestador.sincronizar(definicion, definicion.rutaBase, contenedor, TemaShell.Claro);
    entregas.set('primero', crearModulo(nuevo));
    await orquestador.sincronizar(
      { ...definicion, url: 'https://otra-entrega.example/remoteEntry.json' },
      definicion.rutaBase,
      contenedor,
      TemaShell.Oscuro,
    );
    expect(anterior.desmontar).toHaveBeenCalledTimes(1);
    expect(nuevo.actualizar).toHaveBeenCalledTimes(1);
    expect(contenedor.childElementCount).toBe(1);
  });

  it('revoca la instancia anterior si el destino deja de estar disponible', async () => {
    const montaje = crearMontaje();
    const modulo = crearModulo(montaje);
    entregas.set('primero', modulo);
    await orquestador.sincronizar(definiciones.get('primero'), '/aplicaciones/primero', contenedor, TemaShell.Claro);
    const servicios = serviciosEntregados(modulo);
    await orquestador.sincronizar(undefined, '/aplicaciones/inexistente', contenedor, TemaShell.Claro);
    expect(orquestador.estado()).toBe(EstadoActivacionMf.NoDisponible);
    expect(contenedor.childElementCount).toBe(0);
    expect(montaje.desmontar).toHaveBeenCalledTimes(1);
    expect(await servicios.navegacion?.navegar('lista')).toEqual({ estado: EstadoNavegacion.Cancelada });
  });

  it('delega la salida del MF activo e ignora las solicitudes de un montaje anterior', async () => {
    const modulo = crearModulo(crearMontaje());
    entregas.set('primero', modulo);
    entregas.set('segundo', crearModulo(crearMontaje()));
    await orquestador.sincronizar(definiciones.get('primero'), '/aplicaciones/primero', contenedor, TemaShell.Claro);
    const servicios = serviciosEntregados(modulo);
    servicios.sesion?.cerrar();
    expect(cerrarSesion).toHaveBeenCalledTimes(1);
    await orquestador.sincronizar(definiciones.get('segundo'), '/aplicaciones/segundo', contenedor, TemaShell.Claro);
    servicios.sesion?.cerrar();
    expect(cerrarSesion).toHaveBeenCalledTimes(1);
  });

  it('no concede efectos a las capacidades durante el handshake del montaje', async () => {
    const montaje = crearMontaje();
    const modulo = crearModulo(montaje);
    let respuesta: Promise<ResultadoModal> | undefined;
    modulo.montar.and.callFake(async (_nodo, _contexto, servicios) => {
      respuesta = servicios.modales?.mostrar({
        tipo: TipoModal.Confirmacion,
        titulo: 'Prematuro',
        texto: 'Aún no está habilitado.',
      });
      servicios.tema?.cambiar(TemaShell.Claro);
      servicios.sesion?.cerrar();
      return montaje;
    });
    entregas.set('primero', modulo);

    await orquestador.sincronizar(definiciones.get('primero'), '/aplicaciones/primero', contenedor, TemaShell.Oscuro);

    expect(await respuesta).toBe(ResultadoModal.Cancelado);
    expect(cerrarSesion).not.toHaveBeenCalled();
    expect(modales.activo()).toBeNull();
    expect(tema.tema()).toBe(TemaShell.Oscuro);
    expect(orquestador.estado()).toBe(EstadoActivacionMf.Activo);
  });

  it('rechaza un montar síncrono de un bundle JavaScript fuera de contrato', async () => {
    const montaje = crearMontaje();
    const modulo = crearModulo(montaje);
    Reflect.set(modulo, 'montar', () => montaje);
    entregas.set('primero', modulo);

    await orquestador.sincronizar(definiciones.get('primero'), '/aplicaciones/primero', contenedor, TemaShell.Oscuro);

    expect(orquestador.estado()).toBe(EstadoActivacionMf.Error);
    expect(contenedor.childElementCount).toBe(0);
    expect(montaje.desmontar).toHaveBeenCalledTimes(1);
  });

  it('rechaza actualizar asíncrono durante el handshake y limpia el montaje', async () => {
    const montaje = crearMontaje();
    Reflect.set(montaje, 'actualizar', () => Promise.resolve(undefined));
    const modulo = crearModulo(montaje);
    entregas.set('primero', modulo);

    await orquestador.sincronizar(definiciones.get('primero'), '/aplicaciones/primero', contenedor, TemaShell.Oscuro);

    expect(orquestador.estado()).toBe(EstadoActivacionMf.Error);
    expect(contenedor.childElementCount).toBe(0);
    expect(montaje.desmontar).toHaveBeenCalledTimes(1);
    expect(menu.menu()[0]?.hijos?.[0]?.hijos).toBeUndefined();
  });

  it('limpia un resultado sin actualizar aunque ofrezca desmontar', async () => {
    const montaje = crearMontaje();
    Reflect.deleteProperty(montaje, 'actualizar');
    const modulo = crearModulo(montaje);
    entregas.set('primero', modulo);

    await orquestador.sincronizar(definiciones.get('primero'), '/aplicaciones/primero', contenedor, TemaShell.Oscuro);

    expect(orquestador.estado()).toBe(EstadoActivacionMf.Error);
    expect(contenedor.childElementCount).toBe(0);
    expect(montaje.desmontar).toHaveBeenCalledTimes(1);
  });

  it('revoca y retira el nodo antes del desmontaje aunque este falle', async () => {
    const montaje = crearMontaje();
    const modulo = crearModulo(montaje);
    entregas.set('primero', modulo);
    const advertencia = spyOn(console, 'warn').and.callFake(() => undefined);
    await orquestador.sincronizar(definiciones.get('primero'), '/aplicaciones/primero', contenedor, TemaShell.Oscuro);
    const servicios = serviciosEntregados(modulo);
    const confirmacion = servicios.modales?.mostrar({
      tipo: TipoModal.Confirmacion,
      titulo: 'Pendiente',
      texto: 'Decisión pendiente.',
    });
    const operacion = diferida<string>();
    const trabajo = servicios.carga?.ejecutar(() => operacion.promesa);
    const nodo = contenedor.firstElementChild;
    let observado: { nodoConectado: boolean; cargaActiva: boolean; modalVisible: boolean } | undefined;
    montaje.desmontar.and.callFake(() => {
      observado = {
        nodoConectado: nodo?.isConnected ?? false,
        cargaActiva: carga.activa(),
        modalVisible: modales.activo() !== null,
      };
      throw new Error('El MF falló al liberar.');
    });

    await orquestador.cerrar(contenedor);

    expect(observado).toEqual({ nodoConectado: false, cargaActiva: false, modalVisible: false });
    expect(orquestador.estado()).toBe(EstadoActivacionMf.Inactivo);
    expect(await confirmacion).toBe(ResultadoModal.Cancelado);
    expect(advertencia).toHaveBeenCalledTimes(1);
    operacion.resolver('resultado conservado');
    expect(await trabajo).toBe('resultado conservado');
  });

  it('las capacidades cerradas no ejecutan operaciones ni alteran el estado global', async () => {
    const montaje = crearMontaje();
    const modulo = crearModulo(montaje);
    entregas.set('primero', modulo);
    await orquestador.sincronizar(definiciones.get('primero'), '/aplicaciones/primero', contenedor, TemaShell.Oscuro);
    const servicios = serviciosEntregados(modulo);
    servicios.notificaciones?.publicar({
      id: 'recibida',
      titulo: 'Antes de salir',
      texto: 'Se conserva.',
      nivel: NivelNotificacion.Exito,
    });
    await orquestador.cerrar(contenedor);
    const operacion = jasmine.createSpy('operacion').and.callFake(async () => 'no debe ejecutarse');

    await expectAsync(servicios.carga?.ejecutar(operacion)).toBeRejected();
    expect(operacion).not.toHaveBeenCalled();
    expect(await servicios.navegacion?.navegar('lista')).toEqual({
      estado: EstadoNavegacion.Cancelada,
    });
    expect(navegacion.navegarDentro).not.toHaveBeenCalled();
    servicios.tema?.cambiar(TemaShell.Claro);
    expect(tema.tema()).toBe(TemaShell.Oscuro);
    expect(
      await servicios.modales?.mostrar({
        tipo: TipoModal.Confirmacion,
        titulo: 'Tardía',
        texto: 'Se cancela.',
      }),
    ).toBe(ResultadoModal.Cancelado);
    expect(
      await servicios.modales?.mostrar({
        tipo: TipoModal.Informacion,
        titulo: 'Tardío',
        texto: 'Se cierra.',
      }),
    ).toBe(ResultadoModal.Cerrado);
    servicios.notificaciones?.abrir();
    servicios.notificaciones?.publicar({
      id: 'tardia',
      titulo: 'Después',
      texto: 'Se ignora.',
      nivel: NivelNotificacion.Informacion,
    });
    expect(notificaciones.abierta()).toBe(false);
    expect(notificaciones.registros().map((registro) => registro.notificacion.id)).toEqual(['recibida']);
  });

  it('no entrega una navegación completada cuando el alcance cerró durante la espera', async () => {
    const resultado = diferida<ResultadoNavegacion>();
    navegacion.navegarDentro.and.returnValue(resultado.promesa);
    const modulo = crearModulo(crearMontaje());
    entregas.set('primero', modulo);
    await orquestador.sincronizar(definiciones.get('primero'), '/aplicaciones/primero', contenedor, TemaShell.Oscuro);
    const pendiente = serviciosEntregados(modulo).navegacion?.navegar('lista');

    await orquestador.cerrar(contenedor);
    resultado.resolver({
      estado: EstadoNavegacion.Completada,
      rutaFinal: '/aplicaciones/primero/lista',
    });

    expect(await pendiente).toEqual({ estado: EstadoNavegacion.Cancelada });
  });

  it('desmonta un resultado tardío sin sustituir la nueva instancia ni su menú', async () => {
    const iniciado = diferida<void>();
    const pendiente = diferida<Montaje>();
    const montajeViejo = crearMontaje();
    const primero = crearModulo(montajeViejo, 'Resumen primero');
    primero.montar.and.callFake(() => {
      iniciado.resolver();
      return pendiente.promesa;
    });
    const montajeNuevo = crearMontaje();
    const segundo = crearModulo(montajeNuevo, 'Resumen segundo');
    entregas.set('primero', primero);
    entregas.set('segundo', segundo);
    const trabajoViejo = orquestador.sincronizar(definiciones.get('primero'), '/aplicaciones/primero', contenedor, TemaShell.Oscuro);
    await iniciado.promesa;

    await orquestador.sincronizar(definiciones.get('segundo'), '/aplicaciones/segundo', contenedor, TemaShell.Oscuro);
    const nodoNuevo = contenedor.firstElementChild;
    pendiente.resolver(montajeViejo);
    await trabajoViejo;

    expect(montajeViejo.desmontar).toHaveBeenCalledTimes(1);
    expect(montajeViejo.actualizar).not.toHaveBeenCalled();
    expect(montajeNuevo.desmontar).not.toHaveBeenCalled();
    expect(contenedor.childElementCount).toBe(1);
    expect(contenedor.firstElementChild).toBe(nodoNuevo);
    expect(orquestador.estado()).toBe(EstadoActivacionMf.Activo);
    const opciones = menu.menu()[0]?.hijos;
    expect(opciones?.find((opcion) => opcion.clave === 'shell:primero')?.hijos).toBeUndefined();
    expect(opciones?.find((opcion) => opcion.clave === 'shell:segundo')?.hijos?.[0]?.etiqueta).toBe('Resumen segundo');
  });

  it('un cierre tardío de un contenedor anterior no cierra la activación nueva', async () => {
    const terminarDesmontaje = diferida<void>();
    const montajeViejo = crearMontaje();
    montajeViejo.desmontar.and.returnValue(terminarDesmontaje.promesa);
    const montajeNuevo = crearMontaje();
    entregas.set('primero', crearModulo(montajeViejo));
    entregas.set('segundo', crearModulo(montajeNuevo));
    await orquestador.sincronizar(definiciones.get('primero'), '/aplicaciones/primero', contenedor, TemaShell.Oscuro);
    const contenedorNuevo = crearContenedor();

    await orquestador.sincronizar(definiciones.get('segundo'), '/aplicaciones/segundo', contenedorNuevo, TemaShell.Oscuro);
    await orquestador.cerrar(contenedor);
    terminarDesmontaje.resolver();
    await terminarDesmontaje.promesa;

    expect(orquestador.estado()).toBe(EstadoActivacionMf.Activo);
    expect(contenedorNuevo.childElementCount).toBe(1);
    expect(montajeNuevo.desmontar).not.toHaveBeenCalled();
    expect(montajeViejo.desmontar).toHaveBeenCalledTimes(1);
  });

  it('la finalización de un cierre no retira una instancia nueva en el mismo contenedor', async () => {
    const desmontajePendiente = diferida<void>();
    const montajeViejo = crearMontaje();
    montajeViejo.desmontar.and.returnValue(desmontajePendiente.promesa);
    const montajeNuevo = crearMontaje();
    entregas.set('primero', crearModulo(montajeViejo));
    entregas.set('segundo', crearModulo(montajeNuevo));
    await orquestador.sincronizar(definiciones.get('primero'), '/aplicaciones/primero', contenedor, TemaShell.Oscuro);

    const cierreViejo = orquestador.cerrar(contenedor);
    expect(contenedor.childElementCount).toBe(0);
    await orquestador.sincronizar(definiciones.get('segundo'), '/aplicaciones/segundo', contenedor, TemaShell.Claro);
    const nodoNuevo = contenedor.firstElementChild;
    desmontajePendiente.resolver();
    await cierreViejo;

    expect(orquestador.estado()).toBe(EstadoActivacionMf.Activo);
    expect(contenedor.firstElementChild).toBe(nodoNuevo);
    expect(montajeNuevo.desmontar).not.toHaveBeenCalled();
  });

  it('retira el nodo y el indicador cuando la promesa de montar rechaza', async () => {
    const modulo = crearModulo(crearMontaje());
    modulo.montar.and.rejectWith(new Error('El remoto no pudo iniciar.'));
    entregas.set('primero', modulo);

    await orquestador.sincronizar(definiciones.get('primero'), '/aplicaciones/primero', contenedor, TemaShell.Oscuro);

    expect(orquestador.estado()).toBe(EstadoActivacionMf.Error);
    expect(contenedor.childElementCount).toBe(0);
    expect(carga.activa()).toBe(false);
    expect(menu.menu()[0]?.hijos?.[0]?.hijos).toBeUndefined();
  });

  it('un fallo de actualizar revoca el montaje y permite recuperar el anfitrión', async () => {
    const montaje = crearMontaje();
    const modulo = crearModulo(montaje);
    entregas.set('primero', modulo);
    await orquestador.sincronizar(definiciones.get('primero'), '/aplicaciones/primero', contenedor, TemaShell.Oscuro);

    montaje.actualizar.and.throwError('Falló la actualización.');
    await orquestador.sincronizar(definiciones.get('primero'), '/aplicaciones/primero/detalle', contenedor, TemaShell.Claro);

    expect(orquestador.estado()).toBe(EstadoActivacionMf.Error);
    expect(contenedor.childElementCount).toBe(0);
    expect(montaje.desmontar).toHaveBeenCalledTimes(1);
    expect(await serviciosEntregados(modulo).navegacion?.navegar('lista')).toEqual({
      estado: EstadoNavegacion.Cancelada,
    });

    const recuperado = crearMontaje();
    modulo.montar.and.resolveTo(recuperado);
    await orquestador.sincronizar(definiciones.get('primero'), '/aplicaciones/primero', contenedor, TemaShell.Claro);

    expect(orquestador.estado()).toBe(EstadoActivacionMf.Activo);
    expect(modulo.montar).toHaveBeenCalledTimes(2);
    expect(recuperado.actualizar).toHaveBeenCalledTimes(1);
    expect(montaje.desmontar).toHaveBeenCalledTimes(1);
  });
});
