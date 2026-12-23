import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { ICONOS_SHELL } from '../../../../constants/iconos.constants';

/** Presenta el contador global y solicita la apertura de la bandeja. */
@Component({
  selector: 'app-campana-notificaciones',
  imports: [LucideDynamicIcon],
  templateUrl: './campana-notificaciones.component.html',
  styleUrl: './campana-notificaciones.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CampanaNotificacionesComponent {
  readonly contador = input(0);
  readonly abierta = input(false);
  /** Conserva la posición de la campana cuando la fuente real todavía no está disponible. */
  readonly deshabilitada = input(false);
  readonly abrirSolicitado = output<void>();

  protected readonly iconos = ICONOS_SHELL;
  /** Limita el distintivo a `99+` y conserva la cantidad exacta en el nombre accesible. */
  protected readonly contadorVisible = computed(() => (this.contador() > 99 ? '99+' : String(this.contador())));

  protected readonly etiqueta = computed(() => {
    if (this.deshabilitada()) return 'Notificaciones no disponibles';
    const accion = this.abierta() ? 'Cerrar notificaciones' : 'Abrir notificaciones';
    const cantidad = this.contador();
    if (cantidad === 0) return accion + ', ninguna sin leer';
    return cantidad === 1 ? accion + ', 1 notificación sin leer' : accion + ', ' + cantidad + ' notificaciones sin leer';
  });
}
