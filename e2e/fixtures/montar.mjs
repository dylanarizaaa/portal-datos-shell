/** Menú de prueba con una página raíz y una página interna agrupada. */
export const menu = [
  { etiqueta: 'Resumen del MF', ruta: '' },
  {
    id: 'gestion',
    etiqueta: 'Gestión de prueba',
    opciones: [{ etiqueta: 'Detalle del MF', ruta: 'detalle' }],
  },
];

/**
 * Monta un MF de prueba mediante el contrato del Shell y registra su ciclo de vida en la ventana.
 *
 * @param elemento Nodo exclusivo del montaje actual.
 * @param contextoInicial Ruta y tema al activar la aplicación.
 * @param servicios Operaciones del portal que se ejercitan desde la interfaz de prueba.
 */
export async function montar(elemento, contextoInicial, servicios) {
  const estado = (window.__mfPrueba ??= { montajes: 0, desmontajes: 0, actualizaciones: 0 });
  estado.montajes++;
  const raiz = document.createElement('section');
  const titulo = document.createElement('h1');
  titulo.textContent = 'Aplicación de prueba';
  const contextoTexto = document.createElement('p');
  contextoTexto.dataset['testid'] = 'contexto-mf';
  const resultadoModal = document.createElement('p');
  resultadoModal.dataset['testid'] = 'resultado-modal';
  const botonNavegar = document.createElement('button');
  botonNavegar.type = 'button';
  botonNavegar.textContent = 'Ir a detalle desde el MF';
  botonNavegar.addEventListener('click', () =>
    servicios.navegacion?.navegar('detalle?estado=pendiente#resumen'),
  );
  const botonModal = document.createElement('button');
  botonModal.type = 'button';
  botonModal.textContent = 'Solicitar confirmación';
  botonModal.addEventListener('click', async () => {
    const resultado = await servicios.modales?.mostrar({
      tipo: 'confirmacion',
      titulo: 'Confirmación del MF',
      texto: 'El Shell presenta esta solicitud.',
      etiquetaConfirmar: 'Continuar operación',
    });
    resultadoModal.textContent = String(resultado);
  });
  const variantesModal = [
    {
      tipo: 'exito',
      titulo: 'Operación completada',
      texto: 'Los cambios se guardaron correctamente.',
    },
    {
      tipo: 'informacion',
      titulo: 'Información del proceso',
      texto: 'Puedes continuar con la siguiente etapa del proceso.',
    },
    {
      tipo: 'error',
      titulo: 'No se completó la operación',
      texto: 'Revisa la información e intenta nuevamente.',
    },
    {
      tipo: 'confirmacion',
      titulo: 'Confirmación con contenido extenso',
      texto: Array.from(
        { length: 40 },
        (_, indice) =>
          `Detalle ${indice + 1}: revisa la información antes de continuar. ${'referencia'.repeat(20)}`,
      ).join('\n\n'),
      etiquetaConfirmar: 'Continuar con la operación después de revisar toda la información',
    },
  ].map((solicitud) => {
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.textContent =
      'Solicitar modal ' + (solicitud.tipo === 'confirmacion' ? 'extenso' : solicitud.tipo);
    boton.addEventListener('click', async () => {
      resultadoModal.textContent = String(await servicios.modales?.mostrar(solicitud));
    });
    return boton;
  });
  const botonTema = document.createElement('button');
  botonTema.type = 'button';
  botonTema.textContent = 'Cambiar tema desde el MF';
  let contexto = contextoInicial;
  botonTema.addEventListener('click', () =>
    servicios.tema?.cambiar(contexto.tema === 'dark' ? 'light' : 'dark'),
  );
  const resultadoCarga = document.createElement('p');
  resultadoCarga.dataset['testid'] = 'resultado-carga';
  /**
   * Mantiene la carga pendiente hasta recibir la respuesta del servidor de prueba o cancelar la
   * confirmación.
   */
  const ejecutarCarga = async (confirmar) => {
    const resultado = await servicios.carga?.ejecutar(async () => {
      if (confirmar) {
        const decision = await servicios.modales?.mostrar({
          tipo: 'confirmacion',
          titulo: 'Confirmación durante la carga',
          texto: 'La operación espera tu respuesta antes de continuar.',
          etiquetaConfirmar: 'Continuar carga',
        });
        if (decision !== 'confirmado') return 'cancelada';
      }
      const respuesta = await fetch('/api/prueba/carga');
      if (!respuesta.ok) throw new Error('La operación de prueba falló.');
      return respuesta.text();
    });
    resultadoCarga.textContent = String(resultado);
  };
  const botonCarga = document.createElement('button');
  botonCarga.type = 'button';
  botonCarga.textContent = 'Ejecutar carga de prueba';
  botonCarga.addEventListener('click', () => ejecutarCarga(false));
  const botonConfirmarCarga = document.createElement('button');
  botonConfirmarCarga.type = 'button';
  botonConfirmarCarga.textContent = 'Confirmar durante carga';
  botonConfirmarCarga.addEventListener('click', () => ejecutarCarga(true));
  const botonNotificaciones = document.createElement('button');
  botonNotificaciones.type = 'button';
  botonNotificaciones.textContent = 'Publicar notificaciones del contrato';
  botonNotificaciones.addEventListener('click', () => {
    servicios.notificaciones?.publicar({
      id: 'revision',
      titulo: 'Revisión finalizada',
      texto: 'El proceso de revisión está disponible.',
      nivel: 'exito',
      rutaInterna: 'detalle',
    });
    servicios.notificaciones?.publicar({
      id: 'documento',
      titulo: 'Documento actualizado',
      texto: 'Consulta la nueva versión del documento.',
      nivel: 'informacion',
    });
  });
  const botonBandeja = document.createElement('button');
  const botonLote = document.createElement('button');
  botonLote.type = 'button';
  botonLote.textContent = 'Publicar lote de notificaciones';
  botonLote.addEventListener('click', () => {
    const niveles = ['informacion', 'exito', 'advertencia', 'error'];
    for (let indice = 0; indice < 20; indice++)
      servicios.notificaciones?.publicar({
        id: 'lote-' + indice,
        titulo: `Resultado ${indice + 1} del proceso de validación`,
        texto:
          indice === 19
            ? 'Referencia: ' + 'documento'.repeat(35)
            : 'Consulta el resultado de la etapa y continúa con el proceso.',
        nivel: niveles[indice % niveles.length],
      });
  });
  botonBandeja.type = 'button';
  botonBandeja.textContent = 'Abrir notificaciones desde el MF';
  botonBandeja.addEventListener('click', () => servicios.notificaciones?.abrir());
  raiz.append(
    titulo,
    contextoTexto,
    botonNavegar,
    botonModal,
    botonTema,
    botonCarga,
    botonConfirmarCarga,
    botonNotificaciones,
    botonLote,
    botonBandeja,
    resultadoModal,
    resultadoCarga,
    ...variantesModal,
  );
  elemento.appendChild(raiz);
  /** Actualiza la ruta y el tema observables sin sustituir la raíz del montaje. */
  const pintar = () => {
    contextoTexto.textContent = contexto.rutaActual + ' | ' + contexto.tema;
    raiz.dataset['tema'] = contexto.tema;
  };
  pintar();
  if (new URL(location.href).searchParams.has('montajeLento'))
    await new Promise((resolver) => setTimeout(resolver, 400));
  return {
    /** Registra el cambio de contexto en la instancia existente. */
    actualizar(nuevo) {
      estado.actualizaciones++;
      contexto = nuevo;
      pintar();
    },
    /** Registra el desmontaje y retira únicamente el contenido de esta instancia. */
    desmontar() {
      estado.desmontajes++;
      raiz.remove();
    },
  };
}
