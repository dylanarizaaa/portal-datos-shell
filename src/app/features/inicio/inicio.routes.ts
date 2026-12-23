import type { Routes } from '@angular/router';
import { InicioPageComponent } from './pages/inicio-page/inicio-page.component';

/** Pantalla propia que se muestra al entrar al portal. */
export const INICIO_ROUTES: Routes = [{ path: '', pathMatch: 'full', component: InicioPageComponent }];
