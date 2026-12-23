import type { Routes } from '@angular/router';
import { MicrofrontendPageComponent } from './pages/microfrontend-page/microfrontend-page.component';

/** Conserva el anfitrión al navegar entre subrutas del MF identificado por la ruta padre. */
export const MICROFRONTEND_ROUTES: Routes = [{ path: '**', component: MicrofrontendPageComponent }];
