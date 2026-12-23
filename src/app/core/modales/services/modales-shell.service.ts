import { computed, Injectable, signal } from '@angular/core';
import {
  esResultadoModalParaTipo,
  esTipoModal,
  ResultadoModal,
  TipoModal,
  type SolicitudModal,
  type SolicitudModalConfirmacion,
  type SolicitudModalInformativo,
} from '@inter/mf-contrato';
import type { ModalPendiente } from '../models/modal-pendiente.model';

/** Administra una cola global de modales sin delegar su estado a las vistas. */
@Injectable({ providedIn: 'root' })
export class ModalesShellService {
  private readonly cola = signal<readonly ModalPendiente[]>([]);
  private readonly resoluciones = new Map<number, (resultado: ResultadoModal) => void>();
  private siguienteId = 0;

  /** Única solicitud que el layout debe representar. */
  readonly activo = computed(() => this.cola()[0] ?? null);

  /** Encola una confirmación que se resuelve al aceptar, cancelar o retirar a su propietario. */
  mostrar(propietarioId: string, solicitud: SolicitudModalConfirmacion): Promise<ResultadoModal.Confirmado | ResultadoModal.Cancelado>;
  /** Encola un aviso cuyo único resultado posible es `Cerrado`. */
  mostrar(propietarioId: string, solicitud: SolicitudModalInformativo): Promise<ResultadoModal.Cerrado>;
  /** Conserva el tipo de respuesta del contrato cuando el tipo de modal se determina en ejecución. */
  mostrar(propietarioId: string, solicitud: SolicitudModal): Promise<ResultadoModal>;
  /**
   * Valida y copia la solicitud antes de incorporarla a la cola en orden de llegada.
   *
   * @param propietarioId Activación que puede retirar la solicitud al desmontarse.
   * @param solicitud Contenido del aviso o de la confirmación que se va a presentar.
   * @returns Una promesa que se resuelve al responder o retirar el modal y se rechaza si la solicitud es inválida.
   */
  mostrar(propietarioId: string, solicitud: SolicitudModal): Promise<ResultadoModal> {
    let copia: SolicitudModal;
    try {
      copia = this.copiarSolicitud(solicitud);
    } catch (error) {
      return Promise.reject(error);
    }

    return new Promise<ResultadoModal>((resolver) => {
      const pendiente: ModalPendiente = Object.freeze({
        id: ++this.siguienteId,
        propietarioId,
        solicitud: copia,
      });
      this.resoluciones.set(pendiente.id, resolver);
      this.cola.update((cola) => Object.freeze([...cola, pendiente]));
    });
  }

  /**
   * Procesa únicamente la respuesta de la solicitud visible.
   *
   * @returns `false` si el evento corresponde a otro modal o el resultado es incompatible con el tipo actual.
   */
  resolver(id: number, resultado: ResultadoModal): boolean {
    const actual = this.activo();
    if (!actual || actual.id !== id || !esResultadoModalParaTipo(actual.solicitud.tipo, resultado)) {
      return false;
    }

    this.cola.update((cola) => Object.freeze(cola.slice(1)));
    this.liquidar(actual.id, resultado);
    return true;
  }

  /**
   * Retira las solicitudes de una activación, cancela sus confirmaciones y cierra sus avisos sin cambiar el orden
   * de las demás.
   */
  retirarPropietario(propietarioId: string): void {
    const retirados = this.cola().filter((modal) => modal.propietarioId === propietarioId);
    if (retirados.length === 0) return;

    this.cola.update((cola) => Object.freeze(cola.filter((modal) => modal.propietarioId !== propietarioId)));
    for (const modal of retirados) {
      this.liquidar(modal.id, modal.solicitud.tipo === TipoModal.Confirmacion ? ResultadoModal.Cancelado : ResultadoModal.Cerrado);
    }
  }

  /**
   * Conserva una copia inmutable de los campos públicos del modal.
   *
   * @throws {TypeError} Si los campos no cumplen el contrato o un aviso incluye una etiqueta de confirmación.
   */
  private copiarSolicitud(solicitud: SolicitudModal): SolicitudModal {
    if (
      typeof solicitud !== 'object' ||
      solicitud === null ||
      !esTipoModal(solicitud.tipo) ||
      typeof solicitud.titulo !== 'string' ||
      typeof solicitud.texto !== 'string'
    ) {
      throw new TypeError('La solicitud de modal no cumple el contrato.');
    }

    const { tipo, titulo, texto } = solicitud;
    if (tipo === TipoModal.Confirmacion) {
      const etiquetaConfirmar = solicitud.etiquetaConfirmar;
      if (etiquetaConfirmar !== undefined && typeof etiquetaConfirmar !== 'string') {
        throw new TypeError('La etiqueta de confirmación debe ser texto.');
      }
      return Object.freeze({
        tipo,
        titulo,
        texto,
        ...(etiquetaConfirmar === undefined ? {} : { etiquetaConfirmar }),
      });
    }
    if (solicitud.etiquetaConfirmar !== undefined) {
      throw new TypeError('Solo los modales de confirmación admiten una etiqueta principal.');
    }
    return Object.freeze({ tipo, titulo, texto });
  }

  /** Retira el registro antes de resolver la promesa para ignorar las respuestas duplicadas. */
  private liquidar(id: number, resultado: ResultadoModal): void {
    const resolver = this.resoluciones.get(id);
    this.resoluciones.delete(id);
    resolver?.(resultado);
  }
}
