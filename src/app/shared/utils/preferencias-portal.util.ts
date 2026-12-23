/** Solo se conservan preferencias visuales del portal en este navegador. */
export enum PreferenciaPortal {
  Tema = 'conecta.portalDatos.tema',
  SidebarColapsado = 'conecta.portalDatos.sidebarColapsado',
}

/** La navegación sigue disponible si el navegador bloquea el almacenamiento local. */
export function leerPreferencia(clave: PreferenciaPortal): string | null {
  try {
    return localStorage.getItem(clave);
  } catch {
    return null;
  }
}

export function guardarPreferencia(clave: PreferenciaPortal, valor: string): void {
  try {
    localStorage.setItem(clave, valor);
  } catch {
    // Sin permisos o espacio, la selección sigue vigente en memoria.
  }
}
