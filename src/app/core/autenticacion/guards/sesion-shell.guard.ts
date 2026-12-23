import { inject } from '@angular/core';
import { type CanActivateFn, RedirectCommand, Router } from '@angular/router';
import { RUTA_ACCESO, RUTA_INICIO, RUTA_SESION_NO_DISPONIBLE } from '../../navegacion/constants/rutas-shell.constants';
import { EstadoSesion } from '../enums/estado-sesion.enum';
import { SesionShellService } from '../services/sesion-shell.service';

/**
 * Autoriza el layout con una sesión activa. Envía al ingreso si falta sesión y ofrece reintentar si falla la
 * verificación.
 */
export const sesionShellGuard: CanActivateFn = async () => {
  const sesion = inject(SesionShellService);
  const router = inject(Router);
  const estado = await sesion.verificar();
  if (estado === EstadoSesion.Activa) return true;
  if (estado === EstadoSesion.SinSesion) return new RedirectCommand(router.parseUrl(RUTA_ACCESO), { info: estado });
  return router.parseUrl(RUTA_SESION_NO_DISPONIBLE);
};

/** Evita montar Login si el BFF ya confirmó una sesión. Un 401 o la salida del error no requieren otro GET. */
export const ingresoGuard: CanActivateFn = async () => {
  const router = inject(Router);
  if (router.currentNavigation()?.extras.info === EstadoSesion.SinSesion || router.url === RUTA_SESION_NO_DISPONIBLE) return true;

  const estado = await inject(SesionShellService).verificar();
  return estado === EstadoSesion.Activa ? router.parseUrl(RUTA_INICIO) : true;
};
