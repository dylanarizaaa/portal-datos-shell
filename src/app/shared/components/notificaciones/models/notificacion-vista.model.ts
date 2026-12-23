import type { NotificacionShell } from '@inter/mf-contrato';

/** Datos de presentación compartidos por bandeja e ítem, sin depender de core. */
export interface NotificacionVista {
  /** Identidad estable calculada por el Shell a partir del origen y el ID. */
  readonly clave: string;
  /** Contenido público original del contrato, sin redefinir sus campos. */
  readonly notificacion: NotificacionShell;
  readonly leida: boolean;
}
