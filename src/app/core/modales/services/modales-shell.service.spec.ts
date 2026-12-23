import { TestBed } from '@angular/core/testing';
import { ResultadoModal, TipoModal, type SolicitudModal, type SolicitudModalConfirmacion } from '@inter/mf-contrato';

import { ModalesShellService } from './modales-shell.service';

describe('ModalesShellService', () => {
  let servicio: ModalesShellService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    servicio = TestBed.inject(ModalesShellService);
  });

  it('mantiene una ventana visible y procesa solicitudes en el orden recibido', async () => {
    const primera = servicio.mostrar('mf-a:1', {
      tipo: TipoModal.Confirmacion,
      titulo: 'Primera',
      texto: '¿Continuar?',
    });
    const segunda = servicio.mostrar('mf-b:1', {
      tipo: TipoModal.Informacion,
      titulo: 'Segunda',
      texto: 'Información',
    });

    const idPrimero = servicio.activo()!.id;
    expect(servicio.activo()!.solicitud.titulo).toBe('Primera');
    expect(servicio.resolver(idPrimero, ResultadoModal.Confirmado)).toBe(true);
    expect(await primera).toBe(ResultadoModal.Confirmado);
    expect(servicio.activo()!.solicitud.titulo).toBe('Segunda');

    servicio.resolver(servicio.activo()!.id, ResultadoModal.Cerrado);
    expect(await segunda).toBe(ResultadoModal.Cerrado);
    expect(servicio.activo()).toBeNull();
  });

  it('ignora respuestas obsoletas y resultados incompatibles con el tipo del modal', async () => {
    const primera = servicio.mostrar('mf-a:1', {
      tipo: TipoModal.Confirmacion,
      titulo: 'Confirmación',
      texto: '¿Continuar?',
    });
    const idPrimero = servicio.activo()!.id;
    expect(servicio.resolver(idPrimero, ResultadoModal.Cerrado)).toBe(false);
    expect(servicio.activo()!.id).toBe(idPrimero);

    servicio.retirarPropietario('mf-a:1');
    expect(await primera).toBe(ResultadoModal.Cancelado);

    const segunda = servicio.mostrar('mf-b:1', {
      tipo: TipoModal.Exito,
      titulo: 'Éxito',
      texto: 'Completado',
    });
    const idSegundo = servicio.activo()!.id;
    expect(servicio.resolver(idPrimero, ResultadoModal.Confirmado)).toBe(false);
    expect(servicio.resolver(idSegundo, ResultadoModal.Confirmado)).toBe(false);
    expect(servicio.activo()!.id).toBe(idSegundo);
    servicio.resolver(idSegundo, ResultadoModal.Cerrado);
    expect(await segunda).toBe(ResultadoModal.Cerrado);
  });

  it('retira solicitudes visibles y en cola solo del propietario que sale', async () => {
    const confirmacion = servicio.mostrar('mf-a:1', {
      tipo: TipoModal.Confirmacion,
      titulo: 'Confirmar',
      texto: 'Contenido',
    });
    const conservada = servicio.mostrar('mf-b:1', {
      tipo: TipoModal.Informacion,
      titulo: 'Conservar',
      texto: 'Contenido',
    });
    const informativo = servicio.mostrar('mf-a:1', {
      tipo: TipoModal.Error,
      titulo: 'Retirar',
      texto: 'Contenido',
    });

    servicio.retirarPropietario('mf-a:1');
    servicio.retirarPropietario('mf-a:1');
    expect(await confirmacion).toBe(ResultadoModal.Cancelado);
    expect(await informativo).toBe(ResultadoModal.Cerrado);
    expect(servicio.activo()!.propietarioId).toBe('mf-b:1');
    servicio.resolver(servicio.activo()!.id, ResultadoModal.Cerrado);
    expect(await conservada).toBe(ResultadoModal.Cerrado);
  });

  it('conserva una foto de la solicitud aunque el emisor modifique su objeto', async () => {
    const solicitud = {
      tipo: TipoModal.Confirmacion,
      titulo: 'Original',
      texto: '<strong>Texto plano</strong>',
      etiquetaConfirmar: 'Guardar',
    } satisfies SolicitudModalConfirmacion;
    const resultado = servicio.mostrar('mf-a:1', solicitud);
    solicitud.titulo = 'Modificado';

    expect(servicio.activo()!.solicitud.titulo).toBe('Original');
    expect(servicio.activo()!.solicitud.texto).toBe('<strong>Texto plano</strong>');
    servicio.retirarPropietario('mf-a:1');
    expect(await resultado).toBe(ResultadoModal.Cancelado);
  });

  it('rechaza solicitudes inválidas sin abrir una ventana', async () => {
    const invalida = {
      tipo: TipoModal.Informacion,
      titulo: 'Información',
      texto: 'Contenido',
      etiquetaConfirmar: 'No corresponde',
    } as unknown as SolicitudModal;
    await expectAsync(servicio.mostrar('mf-a:1', invalida)).toBeRejectedWith(jasmine.any(TypeError));
    expect(servicio.activo()).toBeNull();
  });
});
