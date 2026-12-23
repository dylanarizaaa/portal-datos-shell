import { TipoModal } from '@inter/mf-contrato';
import type { LucideIconInput } from '@lucide/angular';
import { ICONOS_SHELL } from '../../../constants/iconos.constants';

/** Etiquetas predeterminadas. Las solicitudes de confirmación pueden personalizar la acción principal. */
export const ETIQUETAS_MODAL = {
  cancelar: 'Cancelar',
  confirmar: 'Confirmar',
  cerrar: 'Cerrar',
  entendido: 'Entendido',
} as const;

/** Combina el hexágono y los trazos de advertencia de Lucide para distinguir la confirmación de los avisos de error. */
export const ICONOS_TIPO_MODAL = {
  [TipoModal.Confirmacion]: {
    name: 'hexagon-alert',
    node: [...ICONOS_SHELL.hexagon.icon.node, ...ICONOS_SHELL.warning.icon.node.slice(0, 2)],
  },
  [TipoModal.Exito]: ICONOS_SHELL.success,
  [TipoModal.Informacion]: ICONOS_SHELL.info,
  [TipoModal.Error]: ICONOS_SHELL['circle-x'],
} as const satisfies Readonly<Record<TipoModal, LucideIconInput>>;
