import { TipoEntradaCatalogo } from '../../src/app/core/microfrontends/catalogo/enums/tipo-entrada-catalogo.enum';
import type {
  CatalogoMf,
  EntradaCatalogo,
  EntradaMicrofrontend,
} from '../../src/app/core/microfrontends/catalogo/models/catalogo-mf.model';

/** Genera un destino de prueba para verificar que explorar el catálogo no descargue aplicaciones. */
function aplicacion(id: string, etiqueta: string): EntradaMicrofrontend {
  return {
    id,
    etiqueta,
    tipo: TipoEntradaCatalogo.Microfrontend,
    descripcion: 'Aplicación ficticia del escenario de navegación.',
    icono: 'file',
    activo: true,
    url: `/mf/${id}/remoteEntry.json`,
  };
}

/** Agrupa los hijos de cada nivel en el orden esperado por las pruebas de navegación. */
function catalogo(id: string, etiqueta: string, hijos: readonly EntradaCatalogo[], icono = 'blocks'): CatalogoMf {
  return {
    id,
    etiqueta,
    hijos,
    icono,
    tipo: TipoEntradaCatalogo.Catalogo,
    descripcion: 'Agrupación ficticia para comprobar jerarquía y adaptación de la vista.',
    activo: true,
  };
}

/** Sólo para E2E: ramas anidadas y listas densas, independientes de los registros de cualquier ambiente. */
export const CATALOGO_JERARQUIA: readonly CatalogoMf[] = [
  catalogo(
    'procesos',
    'Gobierno de Procesos',
    [
      catalogo('frentes-de-gestion', 'Frentes de gestión de proyectos', [
        aplicacion('planeacion', 'Planeación'),
        ...Array.from({ length: 9 }, (_, indice) => aplicacion(`prueba-proyecto-${indice + 1}`, `Aplicación de proyecto ${indice + 1}`)),
      ]),
      aplicacion('prueba-procesos', 'Frente Gestión de procesos'),
    ],
    'network',
  ),
  catalogo(
    'datos',
    'Gobierno de Datos',
    [
      aplicacion('prueba-gobierno-datos', 'Herramienta de gobierno de datos'),
      catalogo('prueba-conocimiento', 'Base de conocimientos', [aplicacion('prueba-consulta', 'Consulta de prueba')]),
      catalogo(
        'productos-de-datos',
        'Productos de datos',
        Array.from({ length: 5 }, (_, indice) => aplicacion(`prueba-datos-${indice + 1}`, `Producto de prueba ${indice + 1}`)),
      ),
    ],
    'database',
  ),
  catalogo('ti', 'Gobierno TI', [aplicacion('prueba-administracion', 'Catálogo de aplicativos')], 'monitor'),
];
