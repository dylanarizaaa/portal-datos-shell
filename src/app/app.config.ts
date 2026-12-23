import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { routes } from './app.routes';
import { proveedoresConexion } from './core/config/conexion-portal.providers';

/** Registra los servicios globales y enlaza los parámetros de ruta con las entradas de cada página. */
export const appConfig: ApplicationConfig = {
  providers: [provideBrowserGlobalErrorListeners(), ...proveedoresConexion, provideRouter(routes, withComponentInputBinding())],
};
