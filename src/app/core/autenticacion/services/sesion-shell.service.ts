import { HttpClient, HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { firstValueFrom, Subject, takeUntil } from 'rxjs';
import { CargaShellService } from '../../carga/services/carga-shell.service';
import { NotificacionesShellService } from '../../notificaciones/services/notificaciones-shell.service';
import { ENDPOINTS_AUTENTICACION } from '../config/endpoints-autenticacion.config';
import { EstadoSesion } from '../enums/estado-sesion.enum';
import type { PerfilSesion, RespuestaSesion } from '../models/sesion-shell.model';

/** Conserva la identidad confirmada por el BFF durante la navegación del Shell. */
@Injectable({ providedIn: 'root' })
export class SesionShellService {
  private readonly http = inject(HttpClient);
  private readonly notificaciones = inject(NotificacionesShellService);
  private readonly carga = inject(CargaShellService);
  private readonly perfilInterno = signal<PerfilSesion | null>(null);
  private readonly cancelarPeticion = new Subject<void>();
  private pendiente?: Promise<EstadoSesion>;
  readonly perfil = this.perfilInterno.asReadonly();

  /**
   * Reutiliza el perfil confirmado o comparte la consulta en curso. Ignora las respuestas que lleguen después de
   * limpiar la sesión.
   *
   * @returns `Activa` con un perfil confirmado, `SinSesion` ante un 401 o una consulta invalidada y `Error` si falla la verificación.
   */
  verificar(): Promise<EstadoSesion> {
    if (this.perfilInterno()) return Promise.resolve(EstadoSesion.Activa);
    if (this.pendiente) return this.pendiente;

    const consulta = this.carga.ejecutar('sesion-shell', async () => {
      try {
        const respuesta = await firstValueFrom(
          this.http.get<RespuestaSesion>(ENDPOINTS_AUTENTICACION.obtenerSesionActual).pipe(takeUntil(this.cancelarPeticion)),
          { defaultValue: null },
        );
        if (this.pendiente !== consulta) return EstadoSesion.SinSesion;
        if (!respuesta?.exitoso || !respuesta.datos) return EstadoSesion.Error;
        this.perfilInterno.set(respuesta.datos);
        return EstadoSesion.Activa;
      } catch (error) {
        if (this.pendiente !== consulta || (error instanceof HttpErrorResponse && error.status === HttpStatusCode.Unauthorized))
          return EstadoSesion.SinSesion;
        return EstadoSesion.Error;
      } finally {
        if (this.pendiente === consulta) this.pendiente = undefined;
      }
    });
    this.pendiente = consulta;
    return consulta;
  }

  /** Invalida la consulta pendiente antes de cancelarla para impedir que una respuesta tardía restaure el perfil. */
  limpiar(): void {
    this.pendiente = undefined;
    this.cancelarPeticion.next();
    this.perfilInterno.set(null);
    this.notificaciones.limpiar();
  }
}
