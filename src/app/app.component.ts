import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { CargaShellService } from './core/carga/services/carga-shell.service';
import { ModalesShellService } from './core/modales/services/modales-shell.service';
import { IndicadorCargaComponent } from './shared/components/indicador-carga/indicador-carga.component';
import { ScrollbarAutoHideDirective } from './shared/directives/scrollbar-auto-hide/scrollbar-auto-hide.directive';

/** Aloja el enrutador y el indicador de carga común al ingreso público y al portal privado. */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, IndicadorCargaComponent],
  hostDirectives: [ScrollbarAutoHideDirective],
  templateUrl: './app.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppComponent {
  private readonly carga = inject(CargaShellService);
  private readonly modales = inject(ModalesShellService);

  /** El indicador cede el foco a un modal de interacción sin soltar las referencias de carga. */
  protected readonly mostrarCarga = computed(() => this.carga.activa() && !this.modales.activo());
}
