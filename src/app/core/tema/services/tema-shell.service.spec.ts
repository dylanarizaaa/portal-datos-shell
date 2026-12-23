import { TestBed } from '@angular/core/testing';
import { TemaShell } from '@inter/mf-contrato';
import { PreferenciaPortal } from '../../../shared/utils/preferencias-portal.util';

import { TemaShellService } from './tema-shell.service';

describe('TemaShellService', () => {
  const temaOriginal = document.documentElement.getAttribute('data-caos-theme');
  const viewportOriginal = document.documentElement.getAttribute('data-caos-viewport');

  beforeEach(() => {
    localStorage.removeItem(PreferenciaPortal.Tema);
    document.documentElement.removeAttribute('data-caos-theme');
    document.documentElement.removeAttribute('data-caos-viewport');
    TestBed.configureTestingModule({});
  });

  afterEach(() => {
    localStorage.removeItem(PreferenciaPortal.Tema);
    if (temaOriginal === null) document.documentElement.removeAttribute('data-caos-theme');
    else document.documentElement.setAttribute('data-caos-theme', temaOriginal);
    if (viewportOriginal === null) document.documentElement.removeAttribute('data-caos-viewport');
    else document.documentElement.setAttribute('data-caos-viewport', viewportOriginal);
  });

  it('inicia en oscuro sin declarar un tema y mantiene el viewport automático', () => {
    const servicio = TestBed.inject(TemaShellService);
    expect(servicio.tema()).toBe(TemaShell.Oscuro);
    expect(document.documentElement.getAttribute('data-caos-theme')).toBe('dark');
    expect(document.documentElement.getAttribute('data-caos-viewport')).toBe('auto');
  });

  it('respeta un tema válido ya declarado por el documento', () => {
    document.documentElement.setAttribute('data-caos-theme', 'light');
    const servicio = TestBed.inject(TemaShellService);
    expect(servicio.tema()).toBe(TemaShell.Claro);
  });

  it('prioriza el tema guardado y recuerda la siguiente elección', () => {
    document.documentElement.setAttribute('data-caos-theme', 'dark');
    localStorage.setItem(PreferenciaPortal.Tema, TemaShell.Claro);
    const servicio = TestBed.inject(TemaShellService);
    expect(servicio.tema()).toBe(TemaShell.Claro);
    servicio.alternar();
    expect(localStorage.getItem(PreferenciaPortal.Tema)).toBe(TemaShell.Oscuro);
  });

  it('descarta una preferencia desconocida sin perder el modo del documento', () => {
    localStorage.setItem(PreferenciaPortal.Tema, 'sepia');
    document.documentElement.setAttribute('data-caos-theme', 'light');
    expect(TestBed.inject(TemaShellService).tema()).toBe(TemaShell.Claro);
  });

  it('permite cambiar el tema aunque el navegador bloquee el almacenamiento', () => {
    spyOn(Storage.prototype, 'getItem').and.throwError('Lectura bloqueada');
    spyOn(Storage.prototype, 'setItem').and.throwError('Escritura bloqueada');
    const servicio = TestBed.inject(TemaShellService);
    servicio.alternar();
    expect(servicio.tema()).toBe(TemaShell.Claro);
  });

  it('aplica el tema solicitado y no vuelve a escribir el modo efectivo', () => {
    const servicio = TestBed.inject(TemaShellService);
    const escribir = spyOn(document.documentElement, 'setAttribute').and.callThrough();

    servicio.cambiar(TemaShell.Claro);
    expect(servicio.tema()).toBe(TemaShell.Claro);
    expect(escribir).toHaveBeenCalledOnceWith('data-caos-theme', 'light');
    servicio.cambiar(TemaShell.Claro);
    expect(escribir).toHaveBeenCalledTimes(1);
  });

  it('ignora un valor externo ajeno al enum y alterna usando los dos temas públicos', () => {
    const servicio = TestBed.inject(TemaShellService);
    servicio.cambiar('sepia' as unknown as TemaShell);
    expect(servicio.tema()).toBe(TemaShell.Oscuro);
    servicio.alternar();
    expect(servicio.tema()).toBe(TemaShell.Claro);
    servicio.alternar();
    expect(servicio.tema()).toBe(TemaShell.Oscuro);
  });
});
