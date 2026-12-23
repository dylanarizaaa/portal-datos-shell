/** Distingue la falta de disponibilidad en el catálogo de un fallo al activar un MF autorizado. */
export enum EstadoActivacionMf {
  Inactivo = 'inactivo',
  Cargando = 'cargando',
  Activo = 'activo',
  NoDisponible = 'no-disponible',
  Error = 'error',
}
