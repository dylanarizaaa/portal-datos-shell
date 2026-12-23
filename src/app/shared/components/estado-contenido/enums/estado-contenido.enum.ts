/** Variantes de presentación que distinguen la falta de accesos de un error o de un contenido vacío. */
export enum EstadoContenido {
  Vacio = 'vacio',
  SinAccesos = 'sin-accesos',
  Error = 'error',
  PrimerUso = 'primer-uso',
  SinResultados = 'sin-resultados',
}
