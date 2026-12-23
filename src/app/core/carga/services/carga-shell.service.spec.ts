import { TestBed } from '@angular/core/testing';

import { CargaShellService } from './carga-shell.service';

/** Permite terminar o rechazar cada operación en el orden que necesita la prueba de cargas simultáneas. */
function crearPromesaPendiente<T>() {
  let resolver!: (valor: T) => void;
  let rechazar!: (error: unknown) => void;
  const promesa = new Promise<T>((resolve, reject) => {
    resolver = resolve;
    rechazar = reject;
  });
  return { promesa, resolver, rechazar };
}

describe('CargaShellService', () => {
  let servicio: CargaShellService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    servicio = TestBed.inject(CargaShellService);
  });

  it('ejecuta una vez y conserva el resultado exacto de la operación', async () => {
    const valor = { id: 'resultado' };
    const pendiente = crearPromesaPendiente<typeof valor>();
    const operacion = jasmine.createSpy('operacion').and.callFake(() => pendiente.promesa);
    const resultado = servicio.ejecutar('mf-a:1', operacion);

    expect(operacion).toHaveBeenCalledTimes(1);
    expect(servicio.total()).toBe(1);
    expect(servicio.activa()).toBe(true);
    pendiente.resolver(valor);
    expect(await resultado).toBe(valor);
    expect(servicio.total()).toBe(0);
    expect(servicio.activa()).toBe(false);
  });

  it('no oculta las tareas restantes cuando termina una de varias operaciones', async () => {
    const primera = crearPromesaPendiente<number>();
    const segunda = crearPromesaPendiente<number>();
    const resultadoPrimero = servicio.ejecutar('mf-a:1', () => primera.promesa);
    const resultadoSegundo = servicio.ejecutar('mf-a:1', () => segunda.promesa);

    expect(servicio.total()).toBe(2);
    primera.resolver(1);
    await resultadoPrimero;
    expect(servicio.total()).toBe(1);
    expect(servicio.activa()).toBe(true);
    segunda.resolver(2);
    await resultadoSegundo;
    expect(servicio.activa()).toBe(false);
  });

  it('retira solo las referencias del propietario y conserva las promesas iniciadas', async () => {
    const primera = crearPromesaPendiente<number>();
    const segunda = crearPromesaPendiente<number>();
    const resultadoPrimero = servicio.ejecutar('mf-a:1', () => primera.promesa);
    const resultadoSegundo = servicio.ejecutar('mf-b:1', () => segunda.promesa);

    servicio.retirarPropietario('mf-a:1');
    servicio.retirarPropietario('mf-a:1');
    expect(servicio.total()).toBe(1);
    primera.resolver(7);
    expect(await resultadoPrimero).toBe(7);
    expect(servicio.total()).toBe(1);
    segunda.resolver(9);
    expect(await resultadoSegundo).toBe(9);
    expect(servicio.total()).toBe(0);
  });

  it('propaga el error original y libera su referencia al rechazar', async () => {
    const error = new Error('Falló el backend');
    const pendiente = crearPromesaPendiente<number>();
    const resultado = servicio.ejecutar('mf-a:1', () => pendiente.promesa);
    const expectativa = expectAsync(resultado).toBeRejectedWith(jasmine.is(error));
    pendiente.rechazar(error);
    await expectativa;
    expect(servicio.activa()).toBe(false);
  });

  it('limpia la referencia si la función lanza antes de devolver su promesa', async () => {
    const error = new Error('Fallo síncrono');
    await expectAsync(
      servicio.ejecutar('mf-a:1', () => {
        throw error;
      }),
    ).toBeRejectedWith(jasmine.is(error));
    expect(servicio.total()).toBe(0);
  });

  it('rechaza una función externa que no devuelve promesa', async () => {
    const invalida = (() => 3) as unknown as () => Promise<number>;
    await expectAsync(servicio.ejecutar('mf-a:1', invalida)).toBeRejectedWith(jasmine.any(TypeError));
    expect(servicio.total()).toBe(0);
  });
});
