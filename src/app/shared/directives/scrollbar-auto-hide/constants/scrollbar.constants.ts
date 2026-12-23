/** Tiempo de inactividad antes de retirar únicamente la representación visual de la barra. */
export const SCROLLBAR_INACTIVIDAD_MS = 1_500;

/**
 * Coordina la directiva con `scrollbar.css`. Ocultar la barra cambia su transparencia y conserva el espacio de
 * desplazamiento. Para la página, el estilo también se aplica a `body`.
 */
export const ATRIBUTOS_SCROLLBAR = {
  automatico: 'data-conecta-scrollbar-auto-hide',
  visible: 'data-conecta-scrollbar-visible',
} as const;
