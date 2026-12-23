import { esModuloMicrofrontend } from './modulo-mf.validator';

describe('Punto de entrada del módulo remoto', () => {
  it('admite un módulo con montar callable y deja el menú a su validación específica', () => {
    const montar = jasmine.createSpy('montar');
    expect(esModuloMicrofrontend({ montar })).toBe(true);
    expect(esModuloMicrofrontend({ montar, menu: [] })).toBe(true);
    expect(esModuloMicrofrontend({ montar, menu: 42 })).toBe(true);
  });

  for (const valor of [
    undefined,
    null,
    4,
    'modulo',
    {},
    { montar: true },
    { montar: null },
    { default: { montar: jasmine.createSpy('montar') } },
  ]) {
    it(`rechaza una exportación sin el punto de entrada nombrado: ${JSON.stringify(valor)}`, () => {
      expect(esModuloMicrofrontend(valor)).toBe(false);
    });
  }
});
