import { resolverOpcionesContextuales, segmentosDelMf } from './contexto-menu.util';

describe('Contexto de navegación del MF', () => {
  const base = '/aplicaciones/gestion';
  const opciones = [
    { etiqueta: 'Información', ruta: 'informacion/:id' },
    { etiqueta: 'Planeación', ruta: 'planeacion/:id', icono: 'calendar' },
  ];

  it('delimita el prefijo, ignora la consulta y el fragmento y admite la barra final', () => {
    expect(segmentosDelMf(base + '/', base + '/informacion/123/?id=456#otro')).toEqual(['informacion', '123']);
    expect(segmentosDelMf(base, base + '-dos/informacion/123')).toEqual([]);
    expect(segmentosDelMf(base, base + '?destino=/informacion/123')).toEqual([]);
  });

  it('resuelve los destinos desde cualquier hermano y conserva el icono y la plantilla original', () => {
    expect(resolverOpcionesContextuales(opciones, ['informacion', '123'])).toEqual([
      { etiqueta: 'Información', ruta: 'informacion/123' },
      { etiqueta: 'Planeación', ruta: 'planeacion/123', icono: 'calendar' },
    ]);
    expect(resolverOpcionesContextuales(opciones, ['planeacion', 'ABC-456', 'detalle'])?.[0]?.ruta).toBe('informacion/ABC-456');
    expect(opciones[0]?.ruta).toBe('informacion/:id');
  });

  it('elige la ruta más específica y sustituye cada parámetro por nombre, sin depender del orden', () => {
    const rutas = [
      { etiqueta: 'Detalle', ruta: 'sedes/:sede/:id' },
      { etiqueta: 'Proyecto', ruta: 'sedes/:sede/proyectos/:id' },
      { etiqueta: 'Plan', ruta: 'plan/:id/:sede' },
    ];
    const resultado = resolverOpcionesContextuales(rutas, ['sedes', 'BOG', 'proyectos', '456']);
    expect(resultado?.map((item) => item.ruta)).toEqual(['sedes/BOG/456', 'sedes/BOG/proyectos/456', 'plan/456/BOG']);
  });

  it('solo activa un contexto estático cuando se entra en una de sus opciones', () => {
    const hijos = [{ etiqueta: 'Resumen', ruta: 'resumen' }];
    expect(resolverOpcionesContextuales(hijos, ['resumen'])).toEqual(hijos);
    expect(resolverOpcionesContextuales(hijos, ['resumenes'])).toBeUndefined();
  });

  it('omite rutas ajenas, incompletas y valores que podrían modificar el destino al sustituirlos', () => {
    for (const valor of ['', ':id', '..', '%2e%2e', '%2F', 'a%252Fb', 'a%3Fb', 'a%23b', '%00', 'a;b', '%ZZ']) {
      expect(resolverOpcionesContextuales(opciones, ['informacion', valor]))
        .withContext(valor)
        .toBeUndefined();
    }
    expect(resolverOpcionesContextuales(opciones, ['informacion'])).toBeUndefined();
    expect(resolverOpcionesContextuales(opciones, ['reportes', '123'])).toBeUndefined();
  });
});
