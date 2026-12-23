import type { MenuCompuesto } from '../../../../core/menu/models/menu-compuesto.model';
import { buscarRama, esRama, ramaDesdeRuta, resolverRamaAbierta } from './rama-sidebar.util';

const menu: MenuCompuesto = [
  {
    clave: 'gobierno',
    etiqueta: 'Gobierno',
    rutaCatalogo: '/catalogo/gobierno',
    hijos: [
      {
        clave: 'mf',
        etiqueta: 'Aplicación',
        mfId: 'app',
        ruta: '/aplicaciones/app',
        hijos: [
          { clave: 'resumen', etiqueta: 'Resumen', ruta: '/aplicaciones/app' },
          {
            clave: 'grupo',
            etiqueta: 'Gestión',
            hijos: [{ clave: 'detalle', etiqueta: 'Detalle', ruta: '/aplicaciones/app/detalle%2F1' }],
          },
        ],
      },
    ],
  },
];

describe('recorridos del sidebar', () => {
  it('selecciona el catálogo con coincidencia exacta sin confundir el menú interno de un MF', () => {
    expect(ramaDesdeRuta(menu, '/catalogo/gobierno?origen=inicio#frentes').map((nodo) => nodo.clave)).toEqual(['gobierno']);
    expect(ramaDesdeRuta(menu, '/catalogo/gobierno-distinto')).toEqual([]);
    expect(ramaDesdeRuta(menu, '/catalogo/gobierno/otro')).toEqual([]);
    expect(ramaDesdeRuta(menu, '/aplicaciones/app').at(-1)?.clave).toBe('resumen');
  });
  it('prefiere la página interna que comparte ruta con el acceso al MF', () => {
    expect(ramaDesdeRuta(menu, '/aplicaciones/app/?origen=portal#resumen').map((nodo) => nodo.clave)).toEqual([
      'gobierno',
      'mf',
      'resumen',
    ]);
  });
  it('respeta segmentos codificados y sus límites al seleccionar el destino más específico', () => {
    expect(ramaDesdeRuta(menu, '/aplicaciones/app/detalle%2F1?estado=pendiente#resumen').at(-1)?.clave).toBe('detalle');
    expect(ramaDesdeRuta(menu, '/aplicaciones/app-distinta')).toEqual([]);
  });
  it('recupera ancestros por clave sin interpretar prefijos ni decodificar datos', () => {
    expect(buscarRama(menu, 'detalle').map((nodo) => nodo.clave)).toEqual(['gobierno', 'mf', 'grupo', 'detalle']);
    expect(buscarRama(menu, 'ajeno')).toEqual([]);
  });
  it('descarta una rama retirada sin saltar a otro grupo que coincida por posición', () => {
    expect(resolverRamaAbierta(menu, ['gobierno', 'mf', 'retirado', 'grupo']).map((nodo) => nodo.clave)).toEqual(['gobierno', 'mf']);
    expect(resolverRamaAbierta(menu, ['mf'])).toEqual([]);
  });
  it('detiene la exploración en el catálogo si el MF todavía no publica opciones', () => {
    expect(
      resolverRamaAbierta([{ clave: 'vacio', etiqueta: 'Sin menú', mfId: 'vacio', ruta: '/aplicaciones/vacio' }], ['vacio']).length,
    ).toBe(0);
    expect(resolverRamaAbierta(menu, ['gobierno', 'mf', 'resumen']).map((nodo) => nodo.clave)).toEqual(['gobierno', 'mf']);
  });
  it('conserva un único destino distinto y los hijos contextuales de la raíz', () => {
    const mf = menu[0]!.hijos![0]!;
    const raiz = mf.hijos![0]!;
    const detalle = { clave: 'detalle', etiqueta: 'Detalle', ruta: mf.ruta + '/detalle' };
    expect(esRama({ ...mf, hijos: [detalle] })).toBeTrue();
    const conContexto = { ...mf, hijos: [{ ...raiz, hijos: [detalle] }] };
    expect(esRama(conContexto)).toBeTrue();
    expect(ramaDesdeRuta([conContexto], detalle.ruta).map((opcion) => opcion.clave)).toEqual(['mf', 'resumen', 'detalle']);
  });
});
