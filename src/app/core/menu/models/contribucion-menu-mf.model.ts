import type { MenuMicrofrontend } from '@inter/mf-contrato';

/** Aporte validado que se retira por identidad de activación, no solo por ID de MF. */
export interface ContribucionMenuMf {
  readonly propietarioId: string;
  readonly mfId: string;
  readonly rutaBase: string;
  readonly opciones: MenuMicrofrontend;
}
