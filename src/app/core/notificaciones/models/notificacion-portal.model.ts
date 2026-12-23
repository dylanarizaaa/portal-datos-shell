import type { NotificacionShell } from '@inter/mf-contrato';

/** Registro del portal que conserva el contenido público y añade origen y lectura. */
export interface NotificacionPortal {
  /** Identidad compuesta del MF y del evento publicado, sin colisiones por separadores. */
  readonly clave: string;
  readonly mfId: string;
  readonly notificacion: NotificacionShell;
  readonly leida: boolean;
}
