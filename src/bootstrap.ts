import { ApplicationRef } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { AppComponent } from './app/app.component';
import { appConfig } from './app/app.config';
import type { RuntimeFederacion } from './app/core/microfrontends/federacion/models/runtime-federacion.model';
import { FEDERACION } from './app/core/microfrontends/federacion/tokens/federacion.token';

/**
 * Inicia Angular con la misma instancia de federación que registró el mapa de importaciones.
 *
 * @param runtime Instancia devuelta por `initFederation` antes de importar Angular.
 */
export function iniciarAplicacion(runtime: RuntimeFederacion): Promise<ApplicationRef> {
  return bootstrapApplication(AppComponent, {
    ...appConfig,
    providers: [...appConfig.providers, { provide: FEDERACION, useValue: runtime }],
  });
}
