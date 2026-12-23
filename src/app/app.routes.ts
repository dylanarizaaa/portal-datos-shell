import type { Routes } from '@angular/router';
import { ingresoGuard, sesionShellGuard } from './core/autenticacion/guards/sesion-shell.guard';
import { accesoMfGuard } from './core/microfrontends/catalogo/guards/acceso-mf.guard';
import {
  PREFIJO_CATALOGO,
  PREFIJO_MICROFRONTENDS,
  RUTA_ACCESO,
  RUTA_INICIO,
  RUTA_MF_NO_DISPONIBLE,
  RUTA_SESION_NO_DISPONIBLE,
} from './core/navegacion/constants/rutas-shell.constants';
import { tituloPortal } from './core/navegacion/utils/rutas-shell.util';
import { ShellLayoutComponent } from './layout/shell-layout/shell-layout.component';

/** La portada, los catálogos y el listado de aplicaciones comparten la misma página. */
const cargarInicio = () => import('./features/inicio/inicio.routes').then((modulo) => modulo.INICIO_ROUTES);

/** Carga bajo demanda la pantalla compartida para errores de sesión, acceso y rutas desconocidas. */
const cargarEstadoRuta = () =>
  import('./layout/components/ruta-no-encontrada/ruta-no-encontrada.component').then((modulo) => modulo.RutaNoEncontradaComponent);

/**
 * Mantiene el ingreso fuera del layout protegido. El guard del catálogo comprueba el acceso al MF antes de
 * cargar su página anfitriona.
 */
export const routes: Routes = [
  {
    path: RUTA_ACCESO.slice(1),
    title: tituloPortal('Iniciar sesión'),
    canActivate: [ingresoGuard],
    loadComponent: () => import('./features/acceso/pages/acceso-page/acceso-page.component').then((modulo) => modulo.AccesoPageComponent),
  },
  {
    path: RUTA_SESION_NO_DISPONIBLE.slice(1),
    title: tituloPortal('Sesión no disponible'),
    loadComponent: cargarEstadoRuta,
    data: {
      pantallaCompleta: true,
      titulo: 'No pudimos verificar tu sesión',
      descripcion: 'Intenta nuevamente para ingresar a DATOS.',
      etiquetaAccion: 'Reintentar',
      destino: RUTA_INICIO,
      accionSecundaria: { etiqueta: 'Ir al inicio de sesión', destino: RUTA_ACCESO },
    },
  },
  {
    path: '',
    component: ShellLayoutComponent,
    canActivate: [sesionShellGuard],
    children: [
      {
        path: RUTA_INICIO.slice(1),
        loadChildren: cargarInicio,
      },
      {
        path: '',
        pathMatch: 'full',
        loadChildren: cargarInicio,
      },
      // Conserva los enlaces al listado compartidos antes de unificar la navegación con CONECTA.
      {
        path: PREFIJO_CATALOGO.slice(1),
        pathMatch: 'full',
        data: { todas: true },
        loadChildren: cargarInicio,
      },
      {
        path: `${PREFIJO_CATALOGO.slice(1)}/:catalogoId`,
        loadChildren: cargarInicio,
      },
      {
        path: PREFIJO_MICROFRONTENDS.slice(1),
        pathMatch: 'full',
        data: { todas: true },
        loadChildren: cargarInicio,
      },
      {
        path: `${PREFIJO_MICROFRONTENDS.slice(1)}/:mfId`,
        canActivate: [accesoMfGuard],
        loadChildren: () => import('./features/microfrontend/microfrontend.routes').then((modulo) => modulo.MICROFRONTEND_ROUTES),
      },
      {
        path: RUTA_MF_NO_DISPONIBLE.slice(1),
        title: tituloPortal('Aplicación no disponible'),
        loadComponent: cargarEstadoRuta,
        data: {
          titulo: 'Aplicación no disponible',
          descripcion: 'Esta aplicación requiere acceso o ya no está habilitada en el portal.',
        },
      },
      {
        path: '**',
        title: tituloPortal('Página no encontrada'),
        loadComponent: cargarEstadoRuta,
      },
    ],
  },
];
