import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { resolverIcono } from '@inter/iconos-conecta';
import { ICONOS_SHELL } from '../../../../shared/constants/iconos.constants';
import type { EntradaInicio } from '../../models/aplicaciones-inicio.model';

/** Un grupo con una sola aplicación conserva su identidad y abre directamente el destino autorizado. */
@Component({
  selector: 'app-tarjeta-inicio',
  imports: [RouterLink, LucideDynamicIcon],
  templateUrl: './tarjeta-inicio.component.html',
  styleUrl: './tarjeta-inicio.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TarjetaInicioComponent {
  readonly entrada = input.required<EntradaInicio>();
  readonly portada = input(false);
  readonly agrupada = input(false);
  readonly mostrarUbicacion = input(false);
  readonly iconos = ICONOS_SHELL;
  readonly icono = computed(() => resolverIcono(this.entrada().icono));

  readonly destino = computed(() => {
    const nodo = this.entrada();
    if ('aplicaciones' in nodo) {
      const unica = nodo.aplicaciones.length === 1 ? nodo.aplicaciones[0] : undefined;
      if (!unica)
        return {
          ruta: nodo.ruta,
          etiqueta: (this.portada() ? 'Ver ' : 'Explorar ') + nodo.etiqueta,
          detalle: nodo.aplicaciones.length + ' aplicaciones',
          icono: this.iconos['arrow-right'],
        };
      return {
        ruta: unica.ruta,
        etiqueta: 'Abrir ' + nodo.etiqueta + ', ' + unica.etiqueta,
        detalle: unica.etiqueta,
        icono: this.iconos['arrow-up-right'],
      };
    }
    return {
      ruta: nodo.ruta,
      etiqueta: 'Abrir ' + nodo.etiqueta,
      detalle: this.mostrarUbicacion() ? nodo.ubicacion : nodo.descripcion,
      icono: this.iconos['arrow-up-right'],
    };
  });
}
