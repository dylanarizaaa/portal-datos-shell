/** Identidad que el BFF devuelve para la sesión del portal. */
export interface PerfilSesion {
  readonly id: string;
  readonly nombre: string | null;
  readonly correo: string | null;
}

/** Campos de la respuesta HTTP que usa el Shell al verificar la sesión. */
export interface RespuestaSesion {
  readonly exitoso: boolean;
  readonly datos: PerfilSesion | null;
}
