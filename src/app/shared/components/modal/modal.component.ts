import { ChangeDetectionStrategy, Component, OnChanges, computed, input, output } from '@angular/core';
import { ResultadoModal, TipoModal, type SolicitudModal } from '@inter/mf-contrato';
import { LucideDynamicIcon } from '@lucide/angular';
import { ICONOS_SHELL } from '../../constants/iconos.constants';
import { FocoDialogoDirective } from '../../directives/foco-dialogo/foco-dialogo.directive';
import { ETIQUETAS_MODAL, ICONOS_TIPO_MODAL } from './constants/modal.constants';

/**
 * Presenta una solicitud de la cola y emite una única respuesta. El fondo intercepta la pulsación solo fuera del
 * diálogo para que los controles puedan recibir el foco.
 *
 * El recorte se aplica a la superficie decorativa para mantener visibles el botón de cierre y su indicador de
 * foco.
 */
@Component({
  selector: 'app-modal',
  imports: [FocoDialogoDirective, LucideDynamicIcon],
  templateUrl: './modal.component.html',
  styleUrl: './modal.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ModalComponent implements OnChanges {
  private static secuencia = 0;
  private respondido = false;

  /** Al recibir `null`, retira el diálogo y permite restaurar el foco anterior. */
  readonly solicitud = input<SolicitudModal | null>(null);
  /** Distingue entradas de la cola que reutilizan el mismo objeto de solicitud. */
  readonly identificador = input<string | number | null>(null);
  readonly resultado = output<ResultadoModal>();

  protected readonly tituloId = 'modal-titulo-' + ++ModalComponent.secuencia;
  protected readonly textoId = this.tituloId + '-texto';
  protected readonly tipos = TipoModal;
  protected readonly iconos = ICONOS_SHELL;
  protected readonly etiquetas = ETIQUETAS_MODAL;
  protected readonly iconoTipo = computed(() => ICONOS_TIPO_MODAL[this.solicitud()?.tipo ?? TipoModal.Informacion]);
  protected readonly etiquetaPrincipal = computed(() => {
    const solicitud = this.solicitud();
    return solicitud?.tipo === TipoModal.Confirmacion
      ? solicitud.etiquetaConfirmar || ETIQUETAS_MODAL.confirmar
      : solicitud?.tipo === TipoModal.Error
        ? ETIQUETAS_MODAL.cerrar
        : ETIQUETAS_MODAL.entendido;
  });

  /** Habilita una nueva respuesta cuando cambia la solicitud o su identificador. */
  ngOnChanges(): void {
    this.respondido = false;
  }

  /** Escape y cierre equivalen a cancelar una confirmación o cerrar un informativo. */
  protected cerrar(): void {
    this.responder(this.solicitud()?.tipo === TipoModal.Confirmacion ? ResultadoModal.Cancelado : ResultadoModal.Cerrado);
  }

  /** Confirma una solicitud de decisión o cierra un aviso informativo. */
  protected aceptar(): void {
    this.responder(this.solicitud()?.tipo === TipoModal.Confirmacion ? ResultadoModal.Confirmado : ResultadoModal.Cerrado);
  }

  /** Ignora las respuestas repetidas o emitidas cuando ya se retiró la solicitud. */
  private responder(resultado: ResultadoModal): void {
    if (!this.solicitud() || this.respondido) return;
    this.respondido = true;
    this.resultado.emit(resultado);
  }
}
