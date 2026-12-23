import { defineConfig } from '@playwright/test';

/**
 * @file Ejecuta el portal en un servidor aislado con remotos de prueba federados.
 * Mantiene las barras de Chromium visibles para verificar su estilo y arrastre.
 * La integración con el artefacto de ingreso se ejecuta por separado con `test:login`.
 */
export default defineConfig({
  testDir: './e2e',
  testIgnore: ['**/integracion-login/**'],
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'list',
  expect: { timeout: 10_000 },
  use: {
    baseURL: 'http://127.0.0.1:4410',
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] },
  },
  webServer: {
    command: 'npm run start -- --port 4410',
    url: 'http://127.0.0.1:4410',
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
