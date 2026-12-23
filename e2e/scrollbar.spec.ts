import { expect, test, type Page } from '@playwright/test';
import { abrirMf, prepararPortal } from './fixtures/portal.fixture';

const visible = 'data-conecta-scrollbar-visible';

/** Contenido dinámico dentro del MF: no registra directivas ni estilos de scrollbar propios. */
async function agregarZona(page: Page): Promise<void> {
  await page.locator('.mf-montaje').evaluate((montaje) => {
    const zona = document.createElement('section');
    zona.setAttribute('aria-label', 'Área desplazable del MF');
    zona.tabIndex = 0;
    zona.id = 'scroll-mf';
    Object.assign(zona.style, {
      overflow: 'auto',
      width: 'min(360px, 100%)',
      height: '180px',
      background: 'var(--conecta-surface-card)',
      border: '1px solid var(--conecta-border-default)',
    });
    const contenido = document.createElement('div');
    Object.assign(contenido.style, { width: '900px', height: '900px', padding: '16px' });
    contenido.textContent = 'Contenido del MF con desplazamiento vertical y horizontal.';
    zona.appendChild(contenido);
    montaje.appendChild(zona);
  });
}

test('el MF dinámico hereda CAOS, oculta sus barras y las reactiva sin mover contenido en ambos temas', async ({ page }, testInfo) => {
  await prepararPortal(page);
  await abrirMf(page);
  await agregarZona(page);
  const zona = page.getByRole('region', { name: 'Área desplazable del MF', exact: true });
  await expect(page.locator('html')).toHaveAttribute('data-conecta-scrollbar-auto-hide', '');
  for (const tema of ['dark', 'light']) {
    if ((await page.locator('html').getAttribute('data-caos-theme')) !== tema) {
      await page.getByRole('button', { name: 'Cambiar tema desde el MF', exact: true }).click();
    }
    await zona.hover();
    await expect(zona).toHaveAttribute(visible, '');
    await page.mouse.wheel(0, 160);
    await expect.poll(() => zona.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    await zona.evaluate((el) => {
      el.scrollLeft = 120;
    });
    await expect.poll(() => zona.evaluate((el) => el.scrollLeft)).toBe(120);
    const antes = await zona.boundingBox();
    const colores = await zona.evaluate((el) => {
      const estilo = getComputedStyle(el);
      return {
        thumb: estilo.getPropertyValue('--_conecta-scrollbar-thumb').trim(),
        track: estilo.getPropertyValue('--_conecta-scrollbar-track').trim(),
      };
    });
    expect(colores.thumb).not.toBe('transparent');
    expect(colores.track).not.toBe('transparent');
    await zona.screenshot({
      path: testInfo.outputPath(`scrollbar-${tema}.png`),
      animations: 'disabled',
    });
    await expect(zona).not.toHaveAttribute(visible, { timeout: 3_000 });
    expect(await zona.boundingBox()).toEqual(antes);
    expect(await zona.evaluate((el) => getComputedStyle(el).getPropertyValue('--_conecta-scrollbar-thumb').trim())).toBe('transparent');
    const caja = (await zona.boundingBox())!;
    await page.mouse.move(caja.x + 30, caja.y + 50);
    await expect(zona).toHaveAttribute(visible, '');
  }
});

test('el teclado y la pulsación mantienen la barra disponible, y el viewport responde sin recargar el MF', async ({ page }, testInfo) => {
  await prepararPortal(page);
  await abrirMf(page);
  await agregarZona(page);
  const zona = page.getByRole('region', { name: 'Área desplazable del MF', exact: true });
  await zona.focus();
  await zona.press('ArrowDown');
  await expect(zona).toHaveAttribute(visible, '');
  await page.waitForTimeout(1_700);
  await expect(zona).toHaveAttribute(visible, '');
  await zona.hover();
  const caja = (await zona.boundingBox())!;
  await page.mouse.move(caja.x + caja.width - 4, caja.y + 18);
  await page.mouse.down();
  await page.waitForTimeout(1_700);
  await expect(zona).toHaveAttribute(visible, '');
  const posicionInicial = await zona.evaluate((el) => el.scrollTop);
  await page.mouse.move(caja.x + caja.width - 4, caja.y + 65, { steps: 5 });
  await expect.poll(() => zona.evaluate((el) => el.scrollTop)).toBeGreaterThan(posicionInicial);
  await page.mouse.up();
  await expect(zona).not.toHaveAttribute(visible, { timeout: 3_000 });
  await page.locator('.mf-montaje').evaluate((el) => {
    const espacio = document.createElement('div');
    espacio.style.height = '200vh';
    el.appendChild(espacio);
  });
  await page.evaluate(() => window.scrollTo(0, 200));
  await expect(page.locator('html')).toHaveAttribute(visible, '');
  expect(await page.locator('body').evaluate((el) => getComputedStyle(el, '::-webkit-scrollbar-thumb').backgroundColor)).not.toBe(
    'rgba(0, 0, 0, 0)',
  );
  await page.screenshot({
    path: testInfo.outputPath('scrollbar-documento.png'),
    animations: 'disabled',
  });
  await expect(page.locator('html')).not.toHaveAttribute(visible, { timeout: 3_000 });
  expect(await page.locator('body').evaluate((el) => getComputedStyle(el, '::-webkit-scrollbar-thumb').backgroundColor)).toBe(
    'rgba(0, 0, 0, 0)',
  );
  expect(await page.evaluate(() => (window as typeof window & { __mfPrueba: { montajes: number } }).__mfPrueba.montajes)).toBe(1);
});

test('la interacción táctil reactiva la zona del MF en móvil, claro y oscuro', async ({ browser, baseURL }, testInfo) => {
  const contexto = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  try {
    const page = await contexto.newPage();
    await prepararPortal(page);
    await page.goto('/aplicaciones/planeacion');
    await expect(page.getByRole('heading', { name: 'Aplicación de prueba', exact: true })).toBeVisible();
    await agregarZona(page);
    const zona = page.getByRole('region', { name: 'Área desplazable del MF', exact: true });
    for (const tema of ['dark', 'light']) {
      if ((await page.locator('html').getAttribute('data-caos-theme')) !== tema) {
        await page.getByRole('button', { name: 'Cambiar tema desde el MF', exact: true }).tap();
      }
      await zona.tap();
      await expect(zona).toHaveAttribute(visible, '');
      await zona.evaluate((el) => {
        el.scrollTop += 80;
      });
      await zona.screenshot({
        path: testInfo.outputPath(`scrollbar-movil-${tema}.png`),
        animations: 'disabled',
      });
      await expect(zona).not.toHaveAttribute(visible, { timeout: 3_000 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
  } finally {
    await contexto.close();
  }
});
