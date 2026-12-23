import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';
import { RUTA_MF_NO_DISPONIBLE } from '../../../navegacion/constants/rutas-shell.constants';
import { CatalogoMfService } from '../services/catalogo-mf.service';

/**
 * Espera el catálogo autorizado también en enlaces directos. Con un catálogo válido, solo admite aplicaciones
 * activas.
 *
 * Si falla la consulta, permite que el anfitrión muestre el reintento sin descargar el remoto.
 */
export const accesoMfGuard: CanActivateFn = async (ruta) => {
  const catalogo = inject(CatalogoMfService);
  const router = inject(Router);
  if (!catalogo.listo() || catalogo.cargando()) await catalogo.cargar();
  if (!catalogo.listo()) return catalogo.error();
  const id = ruta.paramMap.get('mfId');
  return (id !== null && catalogo.obtenerMf(id)?.activo === true) || router.createUrlTree([RUTA_MF_NO_DISPONIBLE]);
};
