import { expect, test } from '@playwright/test';
import { abrirMf, prepararPortal } from './fixtures/portal.fixture';

test.beforeEach(async ({ page }) => prepararPortal(page));

test('las variantes del modal conservan el contrato, la máscara y el teclado en ambos temas y móvil', async ({ page }, testInfo) => {
  const errores: string[] = [];
  page.on('pageerror', (error) => errores.push(error.message));
  await abrirMf(page);
  const variantes = [
    {
      boton: 'Solicitar confirmación',
      titulo: 'Confirmación del MF',
      texto: 'El Shell presenta esta solicitud.',
      accion: 'Cancelar',
      resultado: 'cancelado',
    },
    {
      boton: 'Solicitar modal exito',
      titulo: 'Operación completada',
      texto: 'Los cambios se guardaron correctamente.',
      accion: 'Entendido',
      resultado: 'cerrado',
    },
    {
      boton: 'Solicitar modal informacion',
      titulo: 'Información del proceso',
      texto: 'Puedes continuar con la siguiente etapa del proceso.',
      accion: 'Entendido',
      resultado: 'cerrado',
    },
    {
      boton: 'Solicitar modal error',
      titulo: 'No se completó la operación',
      texto: 'Revisa la información e intenta nuevamente.',
      accion: 'Cerrar',
      resultado: 'cerrado',
    },
  ];
  for (const ancho of [1440, 390]) {
    await page.setViewportSize({ width: ancho, height: 844 });
    for (const tema of ['dark', 'light']) {
      if ((await page.locator('html').getAttribute('data-caos-theme')) !== tema) {
        await page.getByRole('button', { name: 'Cambiar tema desde el MF', exact: true }).click();
      }
      await expect(page.locator('html')).toHaveAttribute('data-caos-theme', tema);
      for (const [indice, variante] of variantes.entries()) {
        const origen = page.getByRole('button', { name: variante.boton, exact: true });
        await origen.click();
        const modal = page.getByRole('dialog', { name: variante.titulo, exact: true });
        await expect(modal).toBeVisible();
        await expect(modal).toHaveAccessibleDescription(variante.texto);
        await expect(modal.getByRole('button', { name: variante.accion, exact: true })).toBeFocused();
        const cierre = modal.getByRole('button', { name: 'Cerrar diálogo', exact: true });
        await page.keyboard.press('Shift+Tab');
        await expect(cierre).toBeFocused();
        await page.keyboard.press('Shift+Tab');
        await expect(modal.locator('.principal')).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(cierre).toBeFocused();
        const geometria = await modal.evaluate((elemento) => {
          const caja = elemento.getBoundingClientRect();
          const cerrar = elemento.querySelector('.cerrar')!.getBoundingClientRect();
          const superficie = getComputedStyle(elemento.querySelector('.superficie')!);
          const mensaje = elemento.querySelector('p')!.getBoundingClientRect();
          const acciones = elemento.querySelector('.acciones')!.getBoundingClientRect();
          const titulo = elemento.querySelector('h2')!.getBoundingClientRect();
          const icono = elemento.querySelector('.estado')!.getBoundingClientRect();
          return {
            ancho: caja.width,
            alto: caja.height,
            espacioAcciones: acciones.top - mensaje.bottom,
            espacioTitulo: titulo.top - icono.bottom,
            icono: elemento.querySelector('.estado')!.getBoundingClientRect().width,
            dentro: caja.left >= 0 && caja.right <= innerWidth && caja.top >= 0 && caja.bottom <= innerHeight,
            cierreDentro: cerrar.left >= caja.left && cerrar.right <= caja.right && cerrar.top >= caja.top && cerrar.bottom <= caja.bottom,
            anchoCierre: cerrar.width,
            altoCierre: cerrar.height,
            mascara: superficie.maskImage,
            composicion: superficie.maskComposite,
          };
        });
        expect(geometria.dentro).toBe(true);
        expect(geometria.ancho).toBe(ancho === 1440 ? 464 : 358);
        expect(geometria.alto).toBeLessThan(ancho === 1440 ? 424 : 352);
        expect(geometria.espacioAcciones).toBeGreaterThan(0);
        expect(geometria.espacioAcciones).toBeLessThanOrEqual(24);
        expect(geometria.espacioTitulo).toBeGreaterThan(0);
        expect(geometria.espacioTitulo).toBeLessThanOrEqual(16);
        expect(geometria.icono).toBe(40);
        expect(geometria.cierreDentro).toBe(true);
        expect(geometria.anchoCierre).toBeGreaterThanOrEqual(44);
        expect(geometria.altoCierre).toBeGreaterThanOrEqual(44);
        expect(geometria.mascara).toContain('modal-recorte');
        expect(geometria.composicion).toContain('exclude');
        await modal.getByRole('heading', { name: variante.titulo, exact: true }).click();
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({
          path: testInfo.outputPath(`modal-${indice}-${tema}-${ancho}.png`),
          animations: 'disabled',
        });
        await cierre.click();
        await expect(modal).toHaveCount(0);
        await expect(page.getByTestId('resultado-modal')).toHaveText(variante.resultado);
        await expect(origen).toBeFocused();
      }
    }
  }
  expect(await page.evaluate(() => document.fonts.check('400 16px Prospero') && document.fonts.check('600 16px Prospero'))).toBe(true);
  expect(errores).toEqual([]);
});

test('el contenido extenso desplaza su interior y conserva el cierre y las respuestas en una pantalla pequeña', async ({
  page,
}, testInfo) => {
  await abrirMf(page);
  await page.setViewportSize({ width: 390, height: 340 });
  const origen = page.getByRole('button', { name: 'Solicitar modal extenso', exact: true });
  await origen.click();
  const modal = page.getByRole('dialog', {
    name: 'Confirmación con contenido extenso',
    exact: true,
  });
  const contenido = modal.locator('.contenido');
  const cierre = modal.getByRole('button', { name: 'Cerrar diálogo', exact: true });
  await expect(modal).toBeVisible();
  expect(await contenido.evaluate((elemento) => elemento.scrollHeight > elemento.clientHeight)).toBe(true);
  await contenido.evaluate((elemento) => {
    elemento.scrollTop = 0;
  });
  const antes = await cierre.boundingBox();
  const desplazamiento = await page.evaluate(() => scrollY);
  await contenido.hover();
  await page.mouse.wheel(0, 500);
  await expect.poll(() => contenido.evaluate((elemento) => elemento.scrollTop)).toBeGreaterThan(0);
  expect(await cierre.boundingBox()).toEqual(antes);
  expect(await page.evaluate(() => scrollY)).toBe(desplazamiento);
  expect(
    await modal.evaluate((elemento) => {
      const caja = elemento.getBoundingClientRect();
      return caja.top >= 0 && caja.bottom <= innerHeight && document.documentElement.scrollWidth <= innerWidth;
    }),
  ).toBe(true);
  expect(await contenido.evaluate((elemento) => elemento.scrollWidth <= elemento.clientWidth)).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath('modal-extenso-movil.png'),
    animations: 'disabled',
  });
  await page.keyboard.press('Escape');
  await expect(modal).toHaveCount(0);
  await expect(page.getByTestId('resultado-modal')).toHaveText('cancelado');
  await expect(origen).toBeFocused();
  await origen.click();
  await modal.getByRole('button', { name: /^Continuar con la operación/ }).click();
  await expect(modal).toHaveCount(0);
  await expect(page.getByTestId('resultado-modal')).toHaveText('confirmado');
  await expect(origen).toBeFocused();
});
