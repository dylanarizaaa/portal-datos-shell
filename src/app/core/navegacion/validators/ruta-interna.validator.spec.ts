import { esRutaInternaValida, resolverRutaInterna } from './ruta-interna.validator';

describe('Política de rutas internas', () => {
  for (const ruta of ['', 'bandeja', 'detalle/123', '?estado=pendiente', '#resumen', 'bandeja?q=uno%20dos#resumen']) {
    it(`admite una ruta relativa con consulta y fragmento: ${ruta}`, () => {
      expect(esRutaInternaValida(ruta)).toBe(true);
    });
  }

  for (const ruta of [
    null,
    4,
    {},
    '/otra-aplicacion',
    '//example.com',
    'https://example.com',
    '../otra',
    'uno/../../otra',
    'uno/./dos',
    'uno\\dos',
    'bandeja(aux:otra)',
    'con espacio',
    'bandeja\n',
    '%2e%2e/otra',
    '%252e%252e/otra',
    '%2F%2Fexample.com',
    'https%3A%2F%2Fexample.com',
    '%',
    '%E0%A4%A',
  ]) {
    it(`rechaza URLs, escapes, controles y outlets auxiliares: ${JSON.stringify(ruta)}`, () => {
      expect(esRutaInternaValida(ruta)).toBe(false);
      expect(resolverRutaInterna('/aplicaciones/planeacion', ruta)).toBeNull();
    });
  }

  it('conserva la raíz y resuelve los destinos bajo el prefijo por segmentos', () => {
    expect(resolverRutaInterna('/aplicaciones/planeacion', '')).toBe('/aplicaciones/planeacion');
    expect(resolverRutaInterna('/aplicaciones/planeacion/', 'detalle/123?modo=ver#resumen')).toBe(
      '/aplicaciones/planeacion/detalle/123?modo=ver#resumen',
    );
    expect(resolverRutaInterna('/aplicaciones/planeacion', '?estado=pendiente#resumen')).toBe(
      '/aplicaciones/planeacion?estado=pendiente#resumen',
    );
    expect(resolverRutaInterna('/aplicaciones/planeacion', 'planeacion-extra')).toBe('/aplicaciones/planeacion/planeacion-extra');
  });

  it('admite una URL en la consulta como dato sin convertirla en destino externo', () => {
    expect(resolverRutaInterna('/aplicaciones/planeacion', '?referencia=https://example.com')).toBe(
      '/aplicaciones/planeacion?referencia=https://example.com',
    );
  });
});
