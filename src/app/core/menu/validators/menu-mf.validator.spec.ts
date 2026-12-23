import type { MenuMicrofrontend } from '@inter/mf-contrato';
import { validarMenuMf } from './menu-mf.validator';

const rutaBase = '/aplicaciones/planeacion';

describe('Menú del MF con el esquema público del contrato', () => {
  it('admite menú ausente, vacío y grupos recursivos sin alterar la entrada', () => {
    expect(validarMenuMf(undefined, rutaBase)).toEqual([]);
    expect(validarMenuMf([], rutaBase)).toEqual([]);
    const menu: MenuMicrofrontend = [
      { etiqueta: 'Resumen', ruta: '' },
      {
        id: 'gestion',
        etiqueta: 'Gestión',
        opciones: [
          {
            id: 'consultas',
            etiqueta: 'Consultas',
            opciones: [{ etiqueta: 'Historial', ruta: 'historial' }],
          },
        ],
      },
    ];
    expect(validarMenuMf(menu, rutaBase)).toBe(menu);
    expect(menu[0]).toEqual({ etiqueta: 'Resumen', ruta: '' });
  });

  for (const entrada of [
    null,
    {},
    [{ etiqueta: 'Vacío', id: 'vacio', opciones: [] }],
    [
      {
        etiqueta: 'Mezcla',
        ruta: 'bandeja',
        id: 'mezcla',
        opciones: [{ etiqueta: 'Hijo', ruta: '' }],
      },
    ],
    [{ etiqueta: 'Campo ajeno', ruta: 'bandeja', activo: true }],
    [{ etiqueta: 'Consulta', ruta: 'bandeja?estado=pendiente' }],
    [{ etiqueta: 'Absoluta', ruta: '/otra' }],
    [{ etiqueta: 'Externa', ruta: 'https://example.com' }],
    [{ etiqueta: 'Escape', ruta: '../otra' }],
  ]) {
    it(`rechaza estructuras o destinos fuera del formato compartido: ${JSON.stringify(entrada)}`, () => {
      expect(() => validarMenuMf(entrada, rutaBase)).toThrow();
    });
  }

  it('admite enlaces con contexto dentro de un grupo y parámetros en distintas posiciones', () => {
    const menu: MenuMicrofrontend = [
      {
        id: 'gestion',
        etiqueta: 'Gestión',
        opciones: [
          {
            ruta: 'proyectos',
            etiqueta: 'Proyectos',
            opciones: [
              { ruta: 'sedes/:sede/informacion/:proyectoId', etiqueta: 'Información' },
              { ruta: 'plan/:proyectoId/sede/:sede', etiqueta: 'Planeación' },
            ],
          },
        ],
      },
    ];
    expect(validarMenuMf(menu, rutaBase)).toBe(menu);
  });

  for (const rutas of [
    [],
    [''],
    ['informacion/:'],
    ['a/:1id'],
    ['a/parte:id'],
    ['a/:id?x'],
    ['a/:id#x'],
    ['../:id'],
    ['a/%2f'],
    ['a/:id/:id'],
    ['a/:id', 'b/:otro'],
    ['a/:id', 'b'],
    ['a/:id', 'a/:id'],
    ['a/:id', ':id/b'],
  ]) {
    it('rechaza opciones contextuales vacías, inseguras, incompatibles o ambiguas ' + JSON.stringify(rutas), () => {
      const opciones = rutas.map((ruta) => ({ etiqueta: 'Hijo', ruta }));
      expect(() => validarMenuMf([{ etiqueta: 'Proyectos', ruta: 'proyectos', opciones }], rutaBase)).toThrow();
    });
  }

  it('rechaza colisiones con enlaces normales y otros contextos independientemente del orden', () => {
    const proyectos = { etiqueta: 'Proyectos', ruta: 'proyectos', opciones: [{ etiqueta: 'Ficha', ruta: 'info/:id' }] };
    const otro = { etiqueta: 'Clientes', ruta: 'clientes', opciones: [{ etiqueta: 'Ficha', ruta: 'info/:cliente' }] };
    const crear = { etiqueta: 'Crear', ruta: 'info/nuevo' };
    for (const menu of [
      [proyectos, crear],
      [crear, proyectos],
      [proyectos, otro],
    ]) {
      expect(() => validarMenuMf(menu, rutaBase)).toThrowError(/ambigu/);
    }
  });

  it('mantiene las rutas parametrizadas dentro de un contexto y solo permite destinos navegables como hijos', () => {
    const hoja = { etiqueta: 'Ficha', ruta: 'info/:id' };
    const anidado = { etiqueta: 'Proyectos', ruta: 'proyectos', opciones: [hoja] };
    const grupo = { etiqueta: 'Grupo', id: 'grupo', opciones: [hoja] };
    for (const opcion of [hoja, grupo, { ...anidado, opciones: [anidado] }, { ...anidado, opciones: [grupo] }]) {
      expect(() => validarMenuMf([opcion], rutaBase)).toThrow();
    }
  });

  it('rechaza destinos duplicados aunque estén en ramas diferentes', () => {
    expect(() =>
      validarMenuMf(
        [
          { etiqueta: 'Primera', ruta: 'bandeja' },
          { id: 'grupo', etiqueta: 'Grupo', opciones: [{ etiqueta: 'Repetida', ruta: 'bandeja' }] },
        ],
        rutaBase,
      ),
    ).toThrowError(/repetidos/);
  });

  it('rechaza grupos con el mismo ID en niveles diferentes', () => {
    expect(() =>
      validarMenuMf(
        [
          {
            id: 'grupo',
            etiqueta: 'Grupo',
            opciones: [{ id: 'grupo', etiqueta: 'Repetido', opciones: [{ etiqueta: 'Resumen', ruta: '' }] }],
          },
        ],
        rutaBase,
      ),
    ).toThrowError(/identificadores/);
  });
});
