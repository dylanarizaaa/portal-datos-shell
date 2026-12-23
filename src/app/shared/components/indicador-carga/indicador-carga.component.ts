import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { ICONOS_SHELL } from '../../constants/iconos.constants';
import { FocoDialogoDirective } from '../../directives/foco-dialogo/foco-dialogo.directive';

/** Bloquea la interacción mientras el contenedor mantiene visible el indicador de carga global. */
@Component({
  selector: 'app-indicador-carga',
  imports: [FocoDialogoDirective, LucideDynamicIcon],
  templateUrl: './indicador-carga.component.html',
  styleUrl: './indicador-carga.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IndicadorCargaComponent {
  /** El contenedor calcula la visibilidad desde las referencias de carga vigentes. */
  readonly visible = input(false);

  protected readonly iconos = ICONOS_SHELL;
}
