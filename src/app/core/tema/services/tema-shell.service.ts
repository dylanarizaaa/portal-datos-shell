import { DOCUMENT } from '@angular/common';
import { inject, Injectable, signal } from '@angular/core';
import { esTemaShell, TemaShell } from '@inter/mf-contrato';
import { guardarPreferencia, leerPreferencia, PreferenciaPortal } from '../../../shared/utils/preferencias-portal.util';
import { TEMA_PREDETERMINADO } from '../constants/tema.constants';

/** Sincroniza el tema de CAOS con la señal que el anfitrión transmite al MF. */
@Injectable({ providedIn: 'root' })
export class TemaShellService {
  private readonly documento = inject(DOCUMENT);
  private readonly temaActual = signal<TemaShell>(TEMA_PREDETERMINADO);

  /** Modo efectivo de solo lectura, compartido por layout y pantalla anfitriona. */
  readonly tema = this.temaActual.asReadonly();

  /** Prioriza el tema elegido en el portal y conserva el tema del documento como respaldo. */
  constructor() {
    const declarado = this.documento.documentElement.getAttribute('data-caos-theme');
    const inicial = [leerPreferencia(PreferenciaPortal.Tema), declarado].find(esTemaShell) ?? TEMA_PREDETERMINADO;
    this.temaActual.set(inicial);
    this.documento.documentElement.setAttribute('data-caos-theme', inicial);
    this.documento.documentElement.setAttribute('data-caos-viewport', 'auto');
  }

  /** Actualiza el documento y la señal solo cuando el tema solicitado es válido y distinto del actual. */
  cambiar(tema: TemaShell): void {
    if (!esTemaShell(tema) || this.temaActual() === tema) return;
    this.temaActual.set(tema);
    this.documento.documentElement.setAttribute('data-caos-theme', tema);
    guardarPreferencia(PreferenciaPortal.Tema, tema);
  }

  /** Atiende el control binario del sidebar usando el mismo estado global. */
  alternar(): void {
    this.cambiar(this.tema() === TemaShell.Claro ? TemaShell.Oscuro : TemaShell.Claro);
  }
}
