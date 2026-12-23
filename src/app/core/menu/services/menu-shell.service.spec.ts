import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { MenuMicrofrontend } from '@inter/mf-contrato';

import { TipoEntradaCatalogo } from '../../microfrontends/catalogo/enums/tipo-entrada-catalogo.enum';
import type { CatalogoMf, EntradaMicrofrontend } from '../../microfrontends/catalogo/models/catalogo-mf.model';
import { CatalogoMfService } from '../../microfrontends/catalogo/services/catalogo-mf.service';
import type { MenuCompuesto } from '../models/menu-compuesto.model';
import { MenuShellService } from './menu-shell.service';

/** Crea un acceso activo con una URL de manifiesto distinta para cada ID. */
function acceso(id: string): EntradaMicrofrontend {
  return {
    id,
    tipo: TipoEntradaCatalogo.Microfrontend,
    etiqueta: id,
    descripcion: 'Aplicación.',
    icono: 'file',
    activo: true,
    url: '/mf/' + id + '/remoteEntry.json',
  };
}

/** Recorre todos los niveles para detectar colisiones entre las claves locales y las del MF. */
function obtenerClaves(opciones: MenuCompuesto): string[] {
  return opciones.flatMap((opcion) => [opcion.clave, ...obtenerClaves(opcion.hijos ?? [])]);
}

describe('MenuShellService', () => {
  let servicio: MenuShellService;
  let grupo: CatalogoMf;

  beforeEach(() => {
    grupo = {
      id: 'gestion',
      tipo: TipoEntradaCatalogo.Catalogo,
      etiqueta: 'Gestión',
      descripcion: 'Aplicaciones.',
      icono: 'network',
      activo: true,
      hijos: [acceso('planeacion'), acceso('datos')],
    };
    const catalogo = {
      arbol: signal<readonly CatalogoMf[]>([grupo]).asReadonly(),
    } satisfies Pick<CatalogoMfService, 'arbol'>;
    TestBed.configureTestingModule({
      providers: [{ provide: CatalogoMfService, useValue: catalogo }],
    });
    servicio = TestBed.inject(MenuShellService);
  });

  it('conserva la jerarquía propia y resuelve los accesos usando el catálogo', () => {
    expect(servicio.menu()[0]!.clave).toBe('shell:gestion');
    expect(servicio.menu()[0]!.mfId).toBeUndefined();
    expect(servicio.menu()[0]!.rutaCatalogo).toBe('/catalogo/gestion');
    expect(servicio.menu()[0]!.ruta).toBeUndefined();
    expect(servicio.menu()[0]!.hijos!.map((opcion) => opcion.mfId)).toEqual(['planeacion', 'datos']);
    expect(servicio.menu()[0]!.hijos!.map((opcion) => opcion.ruta)).toEqual(['/aplicaciones/planeacion', '/aplicaciones/datos']);
    expect(servicio.menu()[0]!.hijos!.every((opcion) => opcion.rutaCatalogo === undefined)).toBe(true);
  });

  it('incorpora el menú recursivo bajo el MF correspondiente sin modificar la configuración', () => {
    const original = structuredClone(grupo);
    const remoto: MenuMicrofrontend = [
      { etiqueta: 'Resumen', ruta: '' },
      {
        id: 'gestion',
        etiqueta: 'Gestión interna',
        opciones: [{ etiqueta: 'Bandeja', ruta: 'bandeja' }],
      },
    ];
    servicio.establecer('activacion-1', 'planeacion', '/aplicaciones/planeacion', remoto);
    const opciones = servicio.menu()[0]!.hijos!;
    expect(opciones[0]!.hijos![0]!.ruta).toBe('/aplicaciones/planeacion');
    expect(opciones[0]!.hijos![1]!.hijos![0]!.ruta).toBe('/aplicaciones/planeacion/bandeja');
    expect(opciones[1]!.hijos).toBeUndefined();
    const claves = obtenerClaves(servicio.menu());
    expect(new Set(claves).size).toBe(claves.length);
    expect(grupo).toEqual(original);
  });

  it('conserva el enlace del padre y resuelve los hijos solo en el contexto de la instancia vigente', () => {
    const base = '/aplicaciones/planeacion';
    const menu: MenuMicrofrontend = [
      {
        etiqueta: 'Proyectos',
        ruta: 'proyectos',
        opciones: [
          { etiqueta: 'Información', ruta: 'informacion/:id' },
          { etiqueta: 'Planeación', ruta: 'plan/:id' },
        ],
      },
    ];
    servicio.establecer('vigente', 'planeacion', base, menu);
    const padre = (ruta: string) => servicio.menu(base + ruta)[0]?.hijos?.[0]?.hijos?.[0];
    expect(padre('/proyectos')?.ruta).toBe(base + '/proyectos');
    expect(padre('/proyectos')?.hijos).toBeUndefined();
    expect(padre('/informacion/123')?.hijos?.[1]?.ruta).toBe(base + '/plan/123');
    expect(padre('/plan/456?x=1#seccion')?.hijos?.[0]?.ruta).toBe(base + '/informacion/456');
    expect(padre('/reportes')?.hijos).toBeUndefined();
    servicio.retirar('vigente');
    expect(padre('/informacion/123')).toBeUndefined();
  });

  it('retira solo la contribución del propietario vigente y conserva los accesos del Shell', () => {
    servicio.establecer('activacion-1', 'planeacion', '/aplicaciones/planeacion', [{ etiqueta: 'Anterior', ruta: '' }]);
    servicio.establecer('activacion-2', 'datos', '/aplicaciones/datos', [{ etiqueta: 'Actual', ruta: 'consulta' }]);
    servicio.retirar('activacion-1');
    expect(servicio.menu()[0]!.hijos![1]!.hijos![0]!.etiqueta).toBe('Actual');

    servicio.retirar('activacion-2');
    expect(servicio.menu()[0]?.hijos?.length).toBe(2);
    expect(servicio.menu()[0]!.hijos![1]!.hijos).toBeUndefined();
    expect(servicio.menu()[0]!.hijos![0]!.ruta).toBe('/aplicaciones/planeacion');
  });

  it('admite una contribución vacía y no crea entradas para un MF ajeno al árbol', () => {
    servicio.establecer('activacion-1', 'planeacion', '/aplicaciones/planeacion', []);
    expect(servicio.menu()[0]!.hijos![0]!.hijos).toEqual([]);
    servicio.establecer('activacion-2', 'ajeno', '/aplicaciones/ajeno', [{ etiqueta: 'Ajeno', ruta: '' }]);
    expect(servicio.menu()[0]?.hijos?.length).toBe(2);
    expect(servicio.menu()[0]!.hijos![0]!.hijos).toBeUndefined();
  });
});
