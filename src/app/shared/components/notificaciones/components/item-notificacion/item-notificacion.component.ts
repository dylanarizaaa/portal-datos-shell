import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import type { NotificacionVista } from '../../models/notificacion-vista.model';
import { ETIQUETAS_NIVEL_NOTIFICACION, ICONOS_NIVEL_NOTIFICACION } from './constants/nivel-notificacion.constants';

/** Emite la clave del evento seleccionado para que el Shell gestione la lectura y el destino. */
@Component({
  selector: 'app-item-notificacion',
  imports: [LucideDynamicIcon],
  templateUrl: './item-notificacion.component.html',
  styleUrl: './item-notificacion.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ItemNotificacionComponent {
  readonly notificacion = input.required<NotificacionVista>();
  readonly seleccionar = output<string>();
  protected readonly icono = computed(() => ICONOS_NIVEL_NOTIFICACION[this.notificacion().notificacion.nivel]);

  protected readonly nombreAccesible = computed(() => {
    const registro = this.notificacion();
    return [
      registro.notificacion.titulo,
      registro.notificacion.texto,
      ETIQUETAS_NIVEL_NOTIFICACION[registro.notificacion.nivel],
      registro.leida ? 'Leída' : 'Sin leer',
    ].join('. ');
  });
}
