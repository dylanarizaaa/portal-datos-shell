import { DOCUMENT } from '@angular/common';
import { inject, Injectable, signal } from '@angular/core';
import {
  EstadoNavegacion,
  ResultadoModal,
  TipoModal,
  type ContextoShell,
  type Montaje,
  type ServiciosShell,
  type SolicitudModal,
  type SolicitudModalConfirmacion,
  type SolicitudModalInformativo,
  type TemaShell,
} from '@inter/mf-contrato';
import { CierreSesionService } from '../../../autenticacion/services/cierre-sesion.service';
import { CargaShellService } from '../../../carga/services/carga-shell.service';
import { MenuShellService } from '../../../menu/services/menu-shell.service';
import { validarMenuMf } from '../../../menu/validators/menu-mf.validator';
import { ModalesShellService } from '../../../modales/services/modales-shell.service';
import { NavegacionShellService } from '../../../navegacion/services/navegacion-shell.service';
import { NotificacionesShellService } from '../../../notificaciones/services/notificaciones-shell.service';
import { TemaShellService } from '../../../tema/services/tema-shell.service';
import type { DefinicionMf } from '../../models/definicion-mf.model';
import { CargadorRemotoService } from '../../federacion/services/cargador-remoto.service';
import { EstadoActivacionMf } from '../enums/estado-activacion-mf.enum';
import type { ActivacionMf } from '../models/activacion-mf.model';

/** Coordina el ciclo de vida de un MF y limita los efectos sobre el portal a la activación vigente. */
@Injectable({ providedIn: 'root' })
export class OrquestadorMfService {
  private readonly documento = inject(DOCUMENT);
  private readonly cargador = inject(CargadorRemotoService);
  private readonly cierreSesion = inject(CierreSesionService);
  private readonly menu = inject(MenuShellService);
  private readonly carga = inject(CargaShellService);
  private readonly modales = inject(ModalesShellService);
  private readonly navegacion = inject(NavegacionShellService);
  private readonly tema = inject(TemaShellService);
  private readonly notificaciones = inject(NotificacionesShellService);
  private readonly estadoInterno = signal(EstadoActivacionMf.Inactivo);
  private actual: ActivacionMf | null = null;
  private secuencia = 0;

  readonly estado = this.estadoInterno.asReadonly();

  /**
   * Actualiza la ruta y el tema en la instancia vigente. Si cambia el remoto o el contenedor, retira la activación
   * anterior antes de iniciar la siguiente.
   *
   * @param definicion Aplicación autorizada. Una definición ausente o inactiva deja al anfitrión sin montaje.
   * @param rutaActual URL del portal, incluida la consulta y el fragmento.
   * @param contenedor Elemento anfitrión que recibe el nodo exclusivo del montaje.
   * @param tema Tema efectivo que debe recibir el MF.
   * @returns El trabajo de activación en curso. Los fallos de montaje se comunican mediante `estado`.
   */
  sincronizar(definicion: DefinicionMf | undefined, rutaActual: string, contenedor: HTMLElement, tema: TemaShell): Promise<void> {
    const previa = this.actual;
    if (!definicion?.activo) {
      if (previa) {
        this.actual = null;
        this.revocar(previa);
        void this.liberar(previa);
      }
      this.estadoInterno.set(EstadoActivacionMf.NoDisponible);
      return Promise.resolve();
    }
    if (
      previa?.definicion.id === definicion.id &&
      previa.definicion.url === definicion.url &&
      previa.definicion.rutaBase === definicion.rutaBase &&
      previa.contenedor === contenedor &&
      this.estadoInterno() !== EstadoActivacionMf.Error
    ) {
      previa.rutaActual = rutaActual;
      previa.tema = tema;
      if (previa.montaje && previa.habilitada) {
        try {
          this.actualizar(previa);
        } catch {
          return this.fallar(previa);
        }
      }
      return previa.trabajo ?? Promise.resolve();
    }
    if (previa) {
      this.revocar(previa);
      void this.liberar(previa);
    }
    const activacion: ActivacionMf = {
      id: 'activacion-' + ++this.secuencia,
      definicion,
      rutaActual,
      tema,
      contenedor,
      nodo: this.documento.createElement('div'),
      vigente: true,
      habilitada: false,
      desmontajeIniciado: false,
    };
    activacion.nodo.className = 'mf-montaje';
    this.actual = activacion;
    this.estadoInterno.set(EstadoActivacionMf.Cargando);
    activacion.trabajo = this.activar(activacion);
    return activacion.trabajo;
  }

  /**
   * Retira el montaje solo si pertenece al contenedor que se cierra. Revoca sus servicios de inmediato y espera
   * que concluya la limpieza de la instancia disponible.
   */
  async cerrar(contenedor: HTMLElement): Promise<void> {
    const activacion = this.actual;
    if (!activacion || activacion.contenedor !== contenedor) return;
    this.actual = null;
    this.revocar(activacion);
    this.estadoInterno.set(EstadoActivacionMf.Inactivo);
    await this.liberar(activacion);
  }

  /**
   * Valida el menú antes de montar el MF. Publica sus opciones y habilita los servicios solo después de la primera
   * actualización válida. Si otro MF toma el relevo durante el montaje, libera el resultado tardío.
   */
  private async activar(activacion: ActivacionMf): Promise<void> {
    await this.carga
      .ejecutar(activacion.id, async () => {
        if (!this.esActual(activacion)) return;
        const definicion = activacion.definicion;
        const modulo = await this.cargador.cargar(definicion);
        if (!this.esActual(activacion)) return;
        const menuValidado = validarMenuMf(modulo.menu, definicion.rutaBase);
        activacion.contenedor.appendChild(activacion.nodo);
        const pendiente: unknown = modulo.montar(activacion.nodo, this.contexto(activacion), this.crearServicios(activacion));
        if (typeof pendiente !== 'object' || pendiente === null || !('then' in pendiente) || typeof pendiente.then !== 'function') {
          await this.limpiarResultadoInvalido(pendiente);
          throw new Error('montar debe devolver una promesa.');
        }
        const resultado: unknown = await pendiente;
        if (!this.esMontaje(resultado)) {
          await this.limpiarResultadoInvalido(resultado);
          throw new Error('El montaje no cumple el contrato.');
        }
        activacion.montaje = resultado;
        if (!this.esActual(activacion)) {
          await this.liberar(activacion);
          return;
        }
        this.actualizar(activacion);
        activacion.habilitada = true;
        this.menu.establecer(activacion.id, definicion.id, definicion.rutaBase, menuValidado);
        this.estadoInterno.set(EstadoActivacionMf.Activo);
      })
      .catch(async () => {
        if (this.esActual(activacion)) await this.fallar(activacion);
        else await this.liberar(activacion);
      });
  }

  /** Vincula cada servicio del contrato a su activación para impedir que una instancia anterior modifique el portal. */
  private crearServicios(activacion: ActivacionMf): ServiciosShell {
    /** Exige que el montaje haya completado su primera actualización y siga vigente. */
    const disponible = (): boolean => this.esActual(activacion) && activacion.habilitada;
    const servicioModales = this.modales;
    function mostrar(solicitud: SolicitudModalConfirmacion): Promise<ResultadoModal.Confirmado | ResultadoModal.Cancelado>;
    function mostrar(solicitud: SolicitudModalInformativo): Promise<ResultadoModal.Cerrado>;
    function mostrar(solicitud: SolicitudModal): Promise<ResultadoModal>;
    /** Si la activación ya terminó, responde con cancelación o cierre sin encolar el modal. */
    function mostrar(solicitud: SolicitudModal): Promise<ResultadoModal> {
      if (!disponible())
        return Promise.resolve(solicitud?.tipo === TipoModal.Confirmacion ? ResultadoModal.Cancelado : ResultadoModal.Cerrado);
      return servicioModales.mostrar(activacion.id, solicitud);
    }
    return Object.freeze({
      modales: { mostrar },
      sesion: {
        /** Delega la salida al Shell solo mientras el MF que la solicita esté activo. */
        cerrar: (): void => {
          if (disponible()) this.cierreSesion.cerrar();
        },
      },
      carga: {
        /** Rechaza el trabajo antes de invocarlo si la activación perdió el acceso al indicador. */
        ejecutar: <T>(operacion: () => Promise<T>): Promise<T> =>
          disponible()
            ? this.carga.ejecutar(activacion.id, operacion)
            : Promise.reject(new Error('La activación ya no admite operaciones de carga.')),
      },
      navegacion: {
        /**
         * Limita el destino a la aplicación de origen y cancela el resultado si la activación cambió durante la
         * navegación.
         */
        navegar: async (rutaInterna: string) => {
          if (!disponible()) return { estado: EstadoNavegacion.Cancelada } as const;
          const resultado = await this.navegacion.navegarDentro(activacion.definicion.rutaBase, rutaInterna);
          return disponible() ? resultado : ({ estado: EstadoNavegacion.Cancelada } as const);
        },
      },
      tema: {
        /** Acepta cambios del tema global solo desde un montaje habilitado. */
        cambiar: (tema: TemaShell): void => {
          if (disponible()) this.tema.cambiar(tema);
        },
      },
      notificaciones: {
        /** Impide que un evento tardío del MF abra la bandeja de otra pantalla. */
        abrir: (): void => {
          if (disponible()) this.notificaciones.abrir();
        },
        /** Asigna el origen de la notificación a partir del MF activo. */
        publicar: (notificacion: Parameters<NotificacionesShellService['incorporar']>[1]): void => {
          if (disponible()) this.notificaciones.incorporar(activacion.definicion.id, notificacion);
        },
      },
    });
  }

  /** Entrega una copia inmutable de la identidad, las rutas y el tema que el contrato expone al MF. */
  private contexto(activacion: ActivacionMf): ContextoShell {
    return Object.freeze({
      mf: Object.freeze({ id: activacion.definicion.id }),
      rutaBase: activacion.definicion.rutaBase,
      rutaActual: activacion.rutaActual,
      tema: activacion.tema,
    });
  }

  /**
   * Entrega al montaje el contexto más reciente de forma síncrona.
   *
   * @throws Si `actualizar` falla o devuelve un valor distinto de `undefined`, incluidas las promesas.
   */
  private actualizar(activacion: ActivacionMf): void {
    const resultado: unknown = activacion.montaje?.actualizar(this.contexto(activacion));
    if (resultado !== undefined) {
      if (resultado instanceof Promise) void resultado.catch(() => undefined);
      throw new Error('actualizar debe devolver undefined de forma síncrona.');
    }
  }

  /** Comprueba la identidad de la activación, incluso cuando se vuelve a abrir el mismo MF. */
  private esActual(activacion: ActivacionMf): boolean {
    return this.actual === activacion && activacion.vigente;
  }

  /**
   * Deshabilita los servicios, retira el menú, los modales y la carga de esta activación y separa su nodo. Se
   * puede llamar antes de recibir el montaje.
   */
  private revocar(activacion: ActivacionMf): void {
    if (!activacion.vigente) return;
    activacion.vigente = false;
    activacion.habilitada = false;
    this.menu.retirar(activacion.id);
    this.modales.retirarPropietario(activacion.id);
    this.carga.retirarPropietario(activacion.id);
    activacion.nodo.remove();
  }

  /**
   * Revoca la activación y ejecuta el desmontaje como máximo una vez. Un fallo del remoto queda registrado sin
   * bloquear la siguiente activación.
   */
  private async liberar(activacion: ActivacionMf): Promise<void> {
    this.revocar(activacion);
    if (activacion.montaje && !activacion.desmontajeIniciado) {
      activacion.desmontajeIniciado = true;
      try {
        await activacion.montaje.desmontar();
      } catch (error) {
        console.warn('El MF no completó su limpieza:', activacion.definicion.id, error);
      } finally {
        activacion.nodo.remove();
      }
    }
  }

  /** Marca el error solo si la activación todavía es la actual y libera sus recursos. */
  private async fallar(activacion: ActivacionMf): Promise<void> {
    this.revocar(activacion);
    if (this.actual === activacion) {
      this.estadoInterno.set(EstadoActivacionMf.Error);
    }
    await this.liberar(activacion);
  }

  /** Comprueba que el resultado exponga ambas operaciones del ciclo de vida antes de utilizarlo. */
  private esMontaje(valor: unknown): valor is Montaje {
    return (
      typeof valor === 'object' &&
      valor !== null &&
      'actualizar' in valor &&
      typeof valor.actualizar === 'function' &&
      'desmontar' in valor &&
      typeof valor.desmontar === 'function'
    );
  }

  /** Intenta desmontar un resultado parcial sin sustituir el error original del contrato si la limpieza también falla. */
  private async limpiarResultadoInvalido(valor: unknown): Promise<void> {
    if (typeof valor === 'object' && valor !== null && 'desmontar' in valor && typeof valor.desmontar === 'function') {
      try {
        await valor.desmontar();
      } catch {
        /* La revocación retira el nodo aunque falle el desmontaje. */
      }
    }
  }
}
