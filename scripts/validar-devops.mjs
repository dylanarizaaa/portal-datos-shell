/**
 * @file Impide compilar un perfil de entrega con marcadores de configuración pendientes. Un
 * perfil desconocido o un archivo ilegible también produce un código de salida de error.
 */
import { readFileSync } from 'node:fs';

const perfil = process.argv[2];
const archivos = {
  production: '../src/environments/environment.prod.ts',
  qa: '../src/environments/environment.qa.ts',
  devops: '../src/ConfigDevOps/environment.ts',
};
const archivo = Object.hasOwn(archivos, perfil) ? archivos[perfil] : undefined;

if (!archivo) {
  console.error('Indica el perfil que se debe validar: production, qa o devops.');
  process.exitCode = 1;
} else {
  try {
    const contenido = readFileSync(new URL(archivo, import.meta.url), 'utf8');
    if (/#\{[^}\r\n]+\}/u.test(contenido)) {
      console.error(
        `No se puede compilar ${perfil}: sustituye los placeholders de ${archivo.slice(3)} antes del build.`,
      );
      process.exitCode = 1;
    }
  } catch {
    console.error(`No se pudo leer la configuración del perfil ${perfil}.`);
    process.exitCode = 1;
  }
}
