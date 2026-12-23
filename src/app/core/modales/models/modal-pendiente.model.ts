import type { SolicitudModal } from '@inter/mf-contrato';

/** Solicitud visible o en cola, identificada por su activación propietaria. */
export interface ModalPendiente {
  /** Distingue las solicitudes para que una respuesta tardía no cierre el siguiente modal. */
  readonly id: number;
  readonly propietarioId: string;
  readonly solicitud: SolicitudModal;
}
