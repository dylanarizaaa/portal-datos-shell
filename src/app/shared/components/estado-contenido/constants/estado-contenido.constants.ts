import type { ICONOS_SHELL } from '../../../constants/iconos.constants';
import { EstadoContenido } from '../enums/estado-contenido.enum';

/** Mensajes predeterminados que cada pantalla puede sustituir según el contexto. */
export const TEXTOS_ESTADO_CONTENIDO: Readonly<Record<EstadoContenido, { readonly titulo: string; readonly descripcion: string }>> = {
  [EstadoContenido.Vacio]: {
    titulo: 'No hay información para mostrar',
    descripcion: 'Cuando haya contenido disponible, aparecerá aquí.',
  },
  [EstadoContenido.SinAccesos]: {
    titulo: 'No tienes aplicaciones asignadas',
    descripcion:
      'Tu sesión en DATOS está activa. Para solicitar acceso a las aplicaciones, comunícate con el administrador de la plataforma.',
  },
  [EstadoContenido.Error]: {
    titulo: 'No pudimos mostrar la información',
    descripcion: 'Intenta nuevamente o vuelve al inicio.',
  },
  [EstadoContenido.PrimerUso]: {
    titulo: 'Comienza a crear',
    descripcion: 'Crea o agrega tu primer registro para comenzar.',
  },
  [EstadoContenido.SinResultados]: {
    titulo: 'No encontramos resultados',
    descripcion: 'Prueba con otros términos o ajusta los filtros de búsqueda.',
  },
};

/** Asocia cada estado con una clave del registro de iconos del Shell. */
export const ICONO_ESTADO_CONTENIDO: Readonly<Record<EstadoContenido, keyof typeof ICONOS_SHELL>> = {
  [EstadoContenido.Vacio]: 'empty',
  [EstadoContenido.SinAccesos]: 'shield-user',
  [EstadoContenido.Error]: 'error',
  [EstadoContenido.PrimerUso]: 'first-use',
  [EstadoContenido.SinResultados]: 'no-results',
};
