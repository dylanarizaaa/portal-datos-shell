import type { Locator } from '@playwright/test';

/** Espera únicamente transiciones finitas del control consultado. */
export async function estabilizar(control: Locator): Promise<void> {
  await control.evaluate(async (nodo) => {
    await new Promise<void>((resolver) => requestAnimationFrame(() => requestAnimationFrame(() => resolver())));
    await Promise.all(
      nodo
        .getAnimations({ subtree: true })
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    );
  });
}

/**
 * Calcula el contraste sobre el fondo efectivo. En los modales incorpora la superficie decorativa que se pinta
 * detrás del contenido.
 */
export async function apariencia(control: Locator) {
  return control.evaluate((nodo) => {
    const lienzo = document.createElement('canvas');
    lienzo.width = lienzo.height = 1;
    const pincel = lienzo.getContext('2d')!;
    /** Convierte un color CSS calculado a canales de ocho bits mediante el lienzo del navegador. */
    const rgba = (color: string): number[] => {
      pincel.clearRect(0, 0, 1, 1);
      pincel.fillStyle = color;
      pincel.fillRect(0, 0, 1, 1);
      return [...pincel.getImageData(0, 0, 1, 1).data];
    };
    /** Aplica la transparencia del primer plano sobre el color acumulado de sus antecesores. */
    const componer = (frente: number[], fondo: number[]): number[] =>
      frente.slice(0, 3).map((valor, i) => valor * (frente[3]! / 255) + fondo[i]! * (1 - frente[3]! / 255));
    const ancestros: Element[] = [];
    for (let actual: Element | null = nodo; actual; actual = actual.parentElement) ancestros.unshift(actual);
    let fondo = [255, 255, 255];
    for (const actual of ancestros) {
      fondo = componer(rgba(getComputedStyle(actual).backgroundColor), fondo);
      const superficie = actual.matches('.dialogo') ? actual.querySelector(':scope > .superficie') : null;
      if (superficie) fondo = componer(rgba(getComputedStyle(superficie).backgroundColor), fondo);
    }
    const estilos = getComputedStyle(nodo),
      texto = componer(rgba(estilos.color), fondo);
    /** Convierte los canales sRGB a valores lineales antes de calcular la luminancia relativa. */
    const luminancia = (canales: number[]): number =>
      canales
        .map((c) => {
          const v = c / 255;
          return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
        })
        .reduce((total, v, i) => total + v * [0.2126, 0.7152, 0.0722][i]!, 0);
    const a = luminancia(texto),
      b = luminancia(fondo);
    return {
      color: estilos.color,
      fondo: estilos.backgroundColor,
      alfa: rgba(estilos.backgroundColor)[3],
      contraste: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
      sombra: estilos.boxShadow,
    };
  });
}
