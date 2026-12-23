import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { EstadoContenidoComponent } from '../../../shared/components/estado-contenido/estado-contenido.component';
import { EstadoContenido } from '../../../shared/components/estado-contenido/enums/estado-contenido.enum';

/** Presentación compartida para errores de ruta y acceso al portal. */
@Component({
  selector: 'app-ruta-no-encontrada',
  imports: [EstadoContenidoComponent, RouterLink],
  templateUrl: './ruta-no-encontrada.component.html',
  styleUrl: './ruta-no-encontrada.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.pantalla-completa]': 'pantallaCompleta' },
})
export class RutaNoEncontradaComponent {
  private readonly datos = inject(ActivatedRoute).snapshot.data;
  private readonly router = inject(Router);
  readonly estado = EstadoContenido.Error;
  readonly pantallaCompleta = this.datos['pantallaCompleta'] === true;
  readonly titulo: string = this.datos['titulo'] ?? 'No encontramos esta página';
  readonly descripcion: string =
    this.datos['descripcion'] ?? 'La dirección no corresponde a una pantalla del portal. Puedes volver al inicio y elegir una aplicación.';
  readonly etiquetaAccion: string = this.datos['etiquetaAccion'] ?? 'Volver al inicio';
  readonly accionSecundaria: { readonly etiqueta: string; readonly destino: string } | undefined = this.datos['accionSecundaria'];

  /** Ejecuta la acción principal configurada en la ruta. Por defecto devuelve al usuario a Inicio. */
  navegar(): void {
    void this.router.navigateByUrl(this.datos['destino'] ?? '/');
  }
}
