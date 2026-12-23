import { InjectionToken } from '@angular/core';

/** Operaciones que abandonan la aplicación mediante la navegación del documento. */
interface NavegacionExterna {
  /** Envía un formulario POST vacío y navega al destino. */
  enviarPost(url: string): void;
}

/** Permite sustituir el envío del formulario de salida en pruebas sin abandonar la página. */
export const NAVEGACION_EXTERNA = new InjectionToken<NavegacionExterna>('Navegación completa al proveedor de cierre', {
  providedIn: 'root',
  factory: () => ({
    enviarPost: (url) => {
      const formulario = document.createElement('form');
      formulario.method = 'POST';
      formulario.action = url;
      formulario.hidden = true;
      document.body.append(formulario);
      formulario.submit();
    },
  }),
});
