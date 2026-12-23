import type { MenuMicrofrontend, OpcionMenuMicrofrontend } from '@inter/mf-contrato';
import { resolverRutaInterna } from '../../navegacion/validators/ruta-interna.validator';
import { rutasCompatibles } from '../utils/contexto-menu.util';
import validarEsquemaGenerado from './generated/menu-mf.validator.mjs';

/** Aplica el esquema del contrato precompilado durante la generación de validadores. */
const validarEsquema = (valor: unknown): valor is MenuMicrofrontend => validarEsquemaGenerado(valor);

/**
 * Valida el menú completo antes del montaje y conserva el orden y la estructura recibidos.
 *
 * @param valor Menú opcional exportado por el MF. La ausencia de menú equivale a una lista vacía.
 * @param rutaBase Prefijo asignado a la aplicación para resolver sus destinos.
 * @throws Si falla el esquema, se repite un grupo, hay rutas ambiguas o faltan parámetros entre hermanos.
 */
export function validarMenuMf(valor: unknown, rutaBase: string): MenuMicrofrontend {
  if (valor === undefined) return [];
  if (!validarEsquema(valor)) throw new Error('El menú del MF no cumple el contrato.');
  const grupos = new Set<string>();
  const destinos = new Set<string>();
  const patrones: string[][] = [];
  /**
   * Registra el destino y devuelve los nombres de parámetros ordenados para comparar los requisitos de cada
   * hermano, independientemente de su posición en el camino.
   */
  const registrar = (ruta: string): string => {
    const partes = ruta.split('/');
    const parametros = partes.filter((parte) => parte.startsWith(':'));
    if (new Set(parametros).size !== parametros.length) throw new Error('La ruta repite un parámetro.');
    if (parametros.length) {
      if (patrones.some((otro) => rutasCompatibles(partes, otro))) throw new Error('El menú contiene patrones ambiguos.');
      patrones.push(partes);
    } else {
      if (resolverRutaInterna(rutaBase, ruta) === null || destinos.has(ruta))
        throw new Error('El menú contiene destinos inválidos o repetidos.');
      destinos.add(ruta);
    }
    return parametros.sort().join('/');
  };
  /** Comparte los identificadores y destinos entre ramas para detectar duplicados en todo el árbol. */
  const recorrer = (opciones: readonly OpcionMenuMicrofrontend[]): void => {
    for (const opcion of opciones) {
      if (typeof opcion.ruta === 'string') {
        registrar(opcion.ruta);
        if (opcion.opciones) {
          const firmas = new Set(opcion.opciones.map((hijo) => registrar(hijo.ruta)));
          if (firmas.size !== 1) throw new Error('Las opciones de un contexto deben compartir los mismos parámetros.');
        }
      } else {
        if (grupos.has(opcion.id)) throw new Error('El menú repite identificadores de grupo.');
        grupos.add(opcion.id);
        recorrer(opcion.opciones);
      }
    }
  };
  recorrer(valor);
  if (patrones.length) {
    for (const ruta of destinos) {
      const partes = ruta ? ruta.split('/') : [];
      if (patrones.some((patron) => rutasCompatibles(partes, patron))) throw new Error('El menú contiene un destino ambiguo.');
    }
  }
  return valor;
}
