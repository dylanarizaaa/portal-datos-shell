import { TestBed } from '@angular/core/testing';
import { NivelNotificacion, type NotificacionShell } from '@inter/mf-contrato';

import { NotificacionesShellService } from './notificaciones-shell.service';

const notificacion: NotificacionShell = {
  id: 'resultado-1',
  titulo: 'Proceso completado',
  texto: 'El resultado está disponible.',
  nivel: NivelNotificacion.Exito,
  rutaInterna: 'historial',
};

describe('NotificacionesShellService', () => {
  let servicio: NotificacionesShellService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    servicio = TestBed.inject(NotificacionesShellService);
  });

  it('deduplica por MF e ID sin reiniciar la lectura de un registro', () => {
    expect(servicio.incorporar('planeacion', notificacion)).toBe(true);
    const registro = servicio.registros()[0]!;
    servicio.marcarLeida(registro.clave);
    expect(servicio.contador()).toBe(0);

    expect(servicio.incorporar('planeacion', notificacion)).toBe(false);
    expect(servicio.registros().length).toBe(1);
    expect(servicio.registros()[0]?.leida).toBe(true);
    expect(servicio.contador()).toBe(0);
  });

  it('conserva IDs iguales de distintos MF y evita colisiones de separadores', () => {
    servicio.incorporar('planeacion', notificacion);
    servicio.incorporar('datos', notificacion);
    servicio.incorporar('a:b', { ...notificacion, id: 'c' });
    servicio.incorporar('a', { ...notificacion, id: 'b:c' });

    expect(servicio.registros().length).toBe(4);
    expect(new Set(servicio.registros().map((registro) => registro.clave)).size).toBe(4);
    expect(servicio.contador()).toBe(4);
  });

  it('fija el origen del adaptador y conserva una foto del payload del contrato', () => {
    const entrada = { ...notificacion, titulo: 'Original', mfId: 'origen-suplantado' };
    servicio.incorporar('origen-real', entrada);
    entrada.titulo = 'Cambiado';

    const registro = servicio.registros()[0]!;
    expect(registro.mfId).toBe('origen-real');
    expect(registro.notificacion.titulo).toBe('Original');
    expect(registro.notificacion).toEqual({ ...notificacion, titulo: 'Original' });
  });

  it('ignora entradas inválidas sin alterar los registros recibidos', () => {
    servicio.incorporar('planeacion', notificacion);
    const invalidas: unknown[] = [
      null,
      { ...notificacion, id: '' },
      { ...notificacion, titulo: 3 },
      { ...notificacion, nivel: 'desconocido' },
      { ...notificacion, rutaInterna: 10 },
    ];
    for (const entrada of invalidas) {
      expect(servicio.incorporar('planeacion', entrada as NotificacionShell)).toBe(false);
    }
    expect(servicio.incorporar('', notificacion)).toBe(false);
    expect(servicio.registros().length).toBe(1);
  });

  it('ofrece una bandeja vacía y conserva los eventos del contrato al abrir y cerrar', () => {
    servicio.abrir();
    expect(servicio.abierta()).toBe(true);
    expect(servicio.registros().length).toBe(0);
    servicio.incorporar('planeacion', notificacion);
    servicio.cerrar();
    expect(servicio.abierta()).toBe(false);
    expect(servicio.registros().length).toBe(1);
  });

  it('mantiene el estado ante selecciones inexistentes y lecturas repetidas', () => {
    servicio.incorporar('planeacion', notificacion);
    const clave = servicio.registros()[0]!.clave;
    expect(servicio.marcarLeida('no-existe')).toBeUndefined();
    expect(servicio.contador()).toBe(1);
    const leido = servicio.marcarLeida(clave);
    expect(leido?.leida).toBe(true);
    expect(leido?.mfId).toBe('planeacion');
    expect(servicio.marcarLeida(clave)).toBe(leido);
    expect(servicio.contador()).toBe(0);
  });
});
