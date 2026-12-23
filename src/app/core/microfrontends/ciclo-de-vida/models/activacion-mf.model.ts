import type { Montaje, TemaShell } from '@inter/mf-contrato';
import type { DefinicionMf } from '../../models/definicion-mf.model';

/** Registro interno mutable, exclusivo del orquestador y de una activación. */
export interface ActivacionMf {
  readonly id: string;
  readonly contenedor: HTMLElement;
  readonly nodo: HTMLElement;
  rutaActual: string;
  tema: TemaShell;
  readonly definicion: DefinicionMf;
  montaje?: Montaje;
  trabajo?: Promise<void>;
  vigente: boolean;
  habilitada: boolean;
  desmontajeIniciado: boolean;
}
