import { NivelNotificacion } from '@inter/mf-contrato';
import { ICONOS_SHELL } from '../../../../../constants/iconos.constants';

/** Nombre accesible del nivel recibido por contrato. */
export const ETIQUETAS_NIVEL_NOTIFICACION: Readonly<Record<NivelNotificacion, string>> = {
  [NivelNotificacion.Informacion]: 'Información',
  [NivelNotificacion.Exito]: 'Éxito',
  [NivelNotificacion.Advertencia]: 'Advertencia',
  [NivelNotificacion.Error]: 'Error',
};

/** Asocia cada nivel del contrato con su icono del registro de Lucide. */
export const ICONOS_NIVEL_NOTIFICACION = {
  [NivelNotificacion.Informacion]: ICONOS_SHELL.info,
  [NivelNotificacion.Exito]: ICONOS_SHELL.success,
  [NivelNotificacion.Advertencia]: ICONOS_SHELL.warning,
  [NivelNotificacion.Error]: ICONOS_SHELL.error,
} as const;
