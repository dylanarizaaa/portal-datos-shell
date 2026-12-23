import { defineConfig } from '@playwright/test';
import configuracion from './playwright.config';

/** Ensayo explícito con el artefacto Angular real del repositorio hermano. */
export default defineConfig({
  ...configuracion,
  testIgnore: [],
  testMatch: '**/integracion-login/*.spec.ts',
});
