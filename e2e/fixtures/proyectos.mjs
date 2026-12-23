/** Menú estático de un remoto que solo comunica cambios de proyecto mediante la navegación. */
export const menu = [
  {
    etiqueta: 'Proyectos',
    ruta: 'proyectos',
    icono: 'folder',
    opciones: [
      { etiqueta: 'Información', ruta: 'informacion/:proyectoId', icono: 'file' },
      { etiqueta: 'Planeación', ruta: 'planeacion/:proyectoId' },
      { etiqueta: 'Documentos', ruta: 'documentos/:proyectoId' },
    ],
  },
  { etiqueta: 'Reportes', ruta: 'reportes' },
  {
    id: 'gestion',
    etiqueta: 'Gestión',
    opciones: [
      {
        etiqueta: 'Sedes',
        ruta: 'sedes',
        opciones: [
          { etiqueta: 'Ficha', ruta: 'sede/:sede/proyecto/:id' },
          { etiqueta: 'Equipo', ruta: 'equipo/:id/:sede' },
        ],
      },
    ],
  },
  {
    id: 'configuracion',
    etiqueta: 'Configuración',
    icono: 'blocks',
    opciones: [
      { etiqueta: 'Preferencias', ruta: 'preferencias' },
      {
        id: 'accesos',
        etiqueta: 'Accesos',
        opciones: [{ etiqueta: 'Permisos', ruta: 'permisos' }],
      },
    ],
  },
];

/** Identifica cada montaje y permite cambiar la ruta desde el MF sin volver a publicar su menú. */
export async function montar(elemento, contexto, servicios) {
  const actual = document.createElement('p');
  actual.dataset['testid'] = 'ruta-proyecto';
  actual.dataset['montaje'] = crypto.randomUUID();
  actual.textContent = contexto.rutaActual;
  elemento.append(actual);
  for (const ruta of ['informacion/123', 'informacion/456', 'reportes', 'proyectos']) {
    const boton = document.createElement('button');
    boton.textContent = 'Abrir ' + ruta;
    boton.onclick = () => servicios.navegacion.navegar(ruta);
    elemento.append(boton);
  }
  return {
    /** Refleja la URL que el Shell entregó al remoto. */
    actualizar(nuevo) {
      actual.textContent = nuevo.rutaActual;
    },
    /** Retira exclusivamente el contenido de esta activación. */
    desmontar() {
      elemento.replaceChildren();
    },
  };
}
