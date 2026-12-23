import type { ModuloMicrofrontend } from '@inter/mf-contrato';

/**
 * Comprueba que el módulo exponga una función `montar`. El orquestador valida por separado el menú y el montaje
 * resultante.
 */
export function esModuloMicrofrontend(valor: unknown): valor is ModuloMicrofrontend {
  return typeof valor === 'object' && valor !== null && 'montar' in valor && typeof valor.montar === 'function';
}
