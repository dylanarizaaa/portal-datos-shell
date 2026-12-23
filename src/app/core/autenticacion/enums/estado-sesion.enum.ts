/** Distingue una sesión confirmada, una sesión ausente y un fallo que admite reintento. */
export enum EstadoSesion {
  Activa = 'activa',
  SinSesion = 'sin-sesion',
  Error = 'error',
}
