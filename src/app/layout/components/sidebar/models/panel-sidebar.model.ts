/** Guarda la posición y el control de origen del panel flotante. El recorrido pertenece al menú lateral. */
export interface PanelSidebar {
  readonly origen: HTMLButtonElement;
  readonly izquierda: number;
  readonly superior: number;
  readonly enfocarContenido: boolean;
}
