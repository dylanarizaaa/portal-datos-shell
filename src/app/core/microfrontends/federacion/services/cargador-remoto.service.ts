import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';
import { MODULO_EXPUESTO, type ModuloMicrofrontend } from '@inter/mf-contrato';
import type { DefinicionMf } from '../../models/definicion-mf.model';
import { FEDERACION } from '../tokens/federacion.token';
import { esModuloMicrofrontend } from '../validators/modulo-mf.validator';

/** Comparte la descarga de un módulo por ID y URL. Cada activación crea su propio montaje. */
@Injectable({ providedIn: 'root' })
export class CargadorRemotoService {
  private readonly documento = inject(DOCUMENT);
  private readonly federacion = inject(FEDERACION);
  private readonly descargas = new Map<string, Promise<ModuloMicrofrontend>>();

  /**
   * Registra el manifiesto y localiza el nombre federado mediante la URL del remoto.
   *
   * @returns La promesa del módulo validado. Si falla, elimina la entrada de caché para que el usuario pueda
   * reintentar.
   */
  cargar(definicion: DefinicionMf): Promise<ModuloMicrofrontend> {
    const clave = definicion.id + '|' + definicion.url;
    const existente = this.descargas.get(clave);
    if (existente) return existente;
    const carga = this.federacion
      .initRemoteEntry(definicion.url)
      .then((runtime) => {
        const ambito = new URL('.', new URL(definicion.url, this.documento.baseURI)).href;
        const nombre = Object.entries(runtime.adapters.remoteInfoRepo.getAll()).find(
          ([, remoto]) => new URL(remoto.scopeUrl.replace(/\/$/, '') + '/', this.documento.baseURI).href === ambito,
        )?.[0];
        if (!nombre) throw new Error('El runtime no registró un remoto para la URL: ' + definicion.url);
        return runtime.loadRemoteModule<unknown>(nombre, MODULO_EXPUESTO);
      })
      .then((modulo) => {
        if (!esModuloMicrofrontend(modulo)) throw new Error('El remoto no expone un montaje válido.');
        return modulo;
      })
      .catch((error: unknown) => {
        this.descargas.delete(clave);
        throw error;
      });
    this.descargas.set(clave, carga);
    return carga;
  }
}
