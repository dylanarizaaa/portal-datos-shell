import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { TemaShell } from '@inter/mf-contrato';
import { TemaShellService } from '../../../../core/tema/services/tema-shell.service';
import { PREFIJO_MICROFRONTENDS } from '../../../../core/navegacion/constants/rutas-shell.constants';
import { ICONOS_SHELL } from '../../../../shared/constants/iconos.constants';
import type { GrupoAplicacionesInicio } from '../../models/aplicaciones-inicio.model';
import { TarjetaInicioComponent } from '../tarjeta-inicio/tarjeta-inicio.component';

/** Distribuye los gobiernos autorizados en el orden del menú y adapta el mapa al tema. */
@Component({
  selector: 'app-bienvenida-inicio',
  imports: [RouterLink, LucideDynamicIcon, TarjetaInicioComponent],
  templateUrl: './bienvenida-inicio.component.html',
  styleUrl: './bienvenida-inicio.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BienvenidaInicioComponent {
  readonly gobiernos = input.required<readonly GrupoAplicacionesInicio[]>();
  readonly total = input.required<number>();
  private readonly tema = inject(TemaShellService).tema;
  readonly mapa = computed(() => (this.tema() === TemaShell.Claro ? '/texturas/colombia-claro.svg' : '/texturas/colombia-oscuro.svg'));
  readonly iconos = ICONOS_SHELL;
  readonly rutaAplicaciones = PREFIJO_MICROFRONTENDS;

  /** Las tarjetas adicionales continúan debajo del banner en el orden de la API. */
  private readonly limitePortada = 4;
  readonly principales = computed(() => this.gobiernos().slice(0, this.limitePortada));
  readonly adicionales = computed(() => this.gobiernos().slice(this.limitePortada));
}
