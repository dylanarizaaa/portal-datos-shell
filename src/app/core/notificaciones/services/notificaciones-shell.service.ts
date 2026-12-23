import { computed, Injectable, signal } from '@angular/core';
import { esNivelNotificacion, type NotificacionShell } from '@inter/mf-contrato';
import type { NotificacionPortal } from '../models/notificacion-portal.model';

/**
 * Conserva en memoria los eventos publicados mediante el contrato y su estado de lectura.
 * Los registros pertenecen a la sesión actual y se conservan al cambiar de aplicación.
 */
@Injectable({ providedIn: 'root' })
export class NotificacionesShellService {
  private readonly registrosActuales = signal<readonly NotificacionPortal[]>([]);
  private readonly bandejaAbierta = signal(false);

  readonly registros = this.registrosActuales.asReadonly();
  readonly abierta = this.bandejaAbierta.asReadonly();
  readonly contador = computed(() => this.registros().filter((registro) => !registro.leida).length);

  /**
   * Registra un evento nuevo como pendiente de lectura. Los reenvíos del mismo evento conservan su estado de
   * lectura.
   *
   * @param mfId Identidad del emisor asignada por el orquestador.
   * @param notificacion Evento del contrato cuyo ID solo debe ser único dentro del MF.
   * @returns `false` si los datos son inválidos o la pareja de emisor e ID ya existe.
   */
  incorporar(mfId: string, notificacion: NotificacionShell): boolean {
    if (typeof mfId !== 'string' || mfId.trim().length === 0) return false;

    let copia: NotificacionShell | null;
    try {
      copia = this.copiarNotificacion(notificacion);
    } catch {
      return false;
    }
    if (!copia) return false;

    const clave = JSON.stringify([mfId, copia.id]);
    if (this.obtener(clave)) return false;
    const registro: NotificacionPortal = Object.freeze({
      clave,
      mfId,
      notificacion: copia,
      leida: false,
    });
    this.registrosActuales.update((registros) => Object.freeze([...registros, registro]));
    return true;
  }

  /** Marca la primera lectura y devuelve el registro para navegar sin buscar el evento por segunda vez. */
  marcarLeida(clave: string): NotificacionPortal | undefined {
    const registro = this.obtener(clave);
    if (!registro || registro.leida) return registro;
    const leido = Object.freeze({ ...registro, leida: true });
    this.registrosActuales.update((registros) => Object.freeze(registros.map((actual) => (actual === registro ? leido : actual))));
    return leido;
  }

  /** Abre la bandeja del portal, incluida su presentación vacía antes del primer evento. */
  abrir(): void {
    this.bandejaAbierta.set(true);
  }

  /** Cierra la presentación de la bandeja sin alterar sus registros. */
  cerrar(): void {
    this.bandejaAbierta.set(false);
  }

  /** Retira la bandeja y los eventos de la identidad que acaba de salir. */
  limpiar(): void {
    this.cerrar();
    this.registrosActuales.set([]);
  }

  private obtener(clave: string): NotificacionPortal | undefined {
    return this.registros().find((registro) => registro.clave === clave);
  }

  /** Valida y copia los campos públicos del evento. El Shell determina el origen y el estado de lectura. */
  private copiarNotificacion(notificacion: NotificacionShell): NotificacionShell | null {
    if (
      typeof notificacion !== 'object' ||
      notificacion === null ||
      typeof notificacion.id !== 'string' ||
      notificacion.id.trim().length === 0 ||
      typeof notificacion.titulo !== 'string' ||
      typeof notificacion.texto !== 'string' ||
      !esNivelNotificacion(notificacion.nivel) ||
      (notificacion.rutaInterna !== undefined && typeof notificacion.rutaInterna !== 'string')
    ) {
      return null;
    }

    return Object.freeze({
      id: notificacion.id,
      titulo: notificacion.titulo,
      texto: notificacion.texto,
      nivel: notificacion.nivel,
      ...(notificacion.rutaInterna === undefined ? {} : { rutaInterna: notificacion.rutaInterna }),
    });
  }
}
