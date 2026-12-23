import { computed, Injectable, signal } from '@angular/core';
import type { ReferenciaCarga } from '../models/referencia-carga.model';

/** Conserva referencias de carga por operación y activación sin cancelar trabajos de negocio. */
@Injectable({ providedIn: 'root' })
export class CargaShellService {
  private readonly referencias = signal<readonly ReferenciaCarga[]>([]);
  private siguienteId = 0;

  /** Cantidad de operaciones que mantienen una referencia visual vigente. */
  readonly total = computed(() => this.referencias().length);
  /** Estado global que consume el indicador de carga del portal. */
  readonly activa = computed(() => this.total() > 0);

  /**
   * Mantiene el indicador hasta que termina la operación, incluso si esta falla. Retirar al propietario libera la
   * referencia visual sin cancelar el trabajo.
   *
   * @param propietarioId Identifica la activación o el proceso del Shell responsable de la carga.
   * @param operacion Trabajo asíncrono que se invoca una sola vez.
   * @returns Una promesa con el resultado o el error original de la operación. Se rechaza con `TypeError` si la
   * operación no devuelve una promesa.
   */
  async ejecutar<T>(propietarioId: string, operacion: () => Promise<T>): Promise<T> {
    if (typeof operacion !== 'function') {
      throw new TypeError('La operación de carga debe ser una función.');
    }
    const referencia: ReferenciaCarga = Object.freeze({
      id: ++this.siguienteId,
      propietarioId,
    });
    this.referencias.update((referencias) => Object.freeze([...referencias, referencia]));

    try {
      const promesa = operacion();
      if (!promesa || typeof promesa.then !== 'function') {
        throw new TypeError('La operación de carga debe devolver una promesa.');
      }
      return await promesa;
    } finally {
      this.retirarReferencia(referencia.id);
    }
  }

  /** Retira todas las referencias de la activación que termina y conserva las de los demás propietarios. */
  retirarPropietario(propietarioId: string): void {
    this.referencias.update((referencias) =>
      referencias.some((referencia) => referencia.propietarioId === propietarioId)
        ? Object.freeze(referencias.filter((referencia) => referencia.propietarioId !== propietarioId))
        : referencias,
    );
  }

  /** Libera una operación al finalizar. Tolera que su propietario ya haya retirado la referencia. */
  private retirarReferencia(id: number): void {
    this.referencias.update((referencias) =>
      referencias.some((referencia) => referencia.id === id)
        ? Object.freeze(referencias.filter((referencia) => referencia.id !== id))
        : referencias,
    );
  }
}
