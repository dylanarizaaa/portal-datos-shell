/**
 * @file Inicializa la federación sin precargar aplicaciones. Si Angular no arranca, muestra la
 * opción de recarga incluida en el HTML.
 */
import { initFederation } from '@angular-architects/native-federation';

initFederation({})
  .then(async (runtime) => {
    const { iniciarAplicacion } = await import('./bootstrap');
    await iniciarAplicacion(runtime);
  })
  .catch((error: unknown) => {
    console.error('No fue posible iniciar el portal:', error);
    const raiz = document.querySelector('app-root');
    raiz?.remove();
    const estado = document.getElementById('fallo-arranque');
    if (estado) {
      estado.hidden = false;
      document.getElementById('recargar-portal')?.addEventListener('click', () => window.location.reload());
      estado.focus();
    }
  });
