/** Referencia visual de una operación, independiente de la duración de su promesa. */
export interface ReferenciaCarga {
  readonly id: number;
  /** Identidad de activación, no únicamente el ID del MF. */
  readonly propietarioId: string;
}
