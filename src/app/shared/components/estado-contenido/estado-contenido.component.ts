import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { ICONOS_SHELL } from '../../constants/iconos.constants';
import { EstadoContenido } from './enums/estado-contenido.enum';
import { VarianteAccionEstadoContenido } from './enums/variante-accion-estado-contenido.enum';
import { ICONO_ESTADO_CONTENIDO, TEXTOS_ESTADO_CONTENIDO } from './constants/estado-contenido.constants';

/** Presenta un estado y su acción opcional. La pantalla que lo utiliza decide cómo recuperar el contenido. */
@Component({
  selector: 'app-estado-contenido',
  imports: [LucideDynamicIcon],
  templateUrl: './estado-contenido.component.html',
  styleUrl: './estado-contenido.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EstadoContenidoComponent {
  readonly estado = input(EstadoContenido.Vacio);
  readonly titulo = input<string>();
  readonly descripcion = input<string>();
  /** Omite el botón cuando la etiqueta está vacía. */
  readonly etiquetaAccion = input<string>();
  /** Reduce la composición para contenedores pequeños, como la bandeja de notificaciones. */
  readonly compacto = input(false);
  /** Al ocultar el título visual conserva su texto como nombre accesible del estado. */
  readonly mostrarTitulo = input(true);
  /** Usa el encabezado de página cuando el estado sustituye todo el contenido principal. */
  readonly tituloPrincipal = input(false);
  readonly varianteAccion = input(VarianteAccionEstadoContenido.Primaria);
  readonly accionSolicitada = output<void>();

  protected readonly variantesAccion = VarianteAccionEstadoContenido;
  protected readonly iconoEfectivo = computed(() => ICONOS_SHELL[ICONO_ESTADO_CONTENIDO[this.estado()]]);
  protected readonly tituloEfectivo = computed(() => this.titulo()?.trim() || TEXTOS_ESTADO_CONTENIDO[this.estado()].titulo);
  protected readonly descripcionEfectiva = computed(() => this.descripcion() ?? TEXTOS_ESTADO_CONTENIDO[this.estado()].descripcion);
}
