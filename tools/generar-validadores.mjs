/**
 * @file Precompila el esquema de menú del contrato con Ajv para evitar la compilación dinámica en
 * el navegador. Con `--verificar` compara los archivos versionados sin sobrescribirlos.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import standaloneCode from 'ajv/dist/standalone/index.js';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
/**
 * Lee el esquema que se encuentra en la versión instalada del contrato.
 *
 * @param {string} ruta Ruta del archivo JSON resuelta por Node.js.
 */
const leer = (ruta) => JSON.parse(readFileSync(ruta, 'utf8'));

const esquema = leer(require.resolve('@inter/mf-contrato/menu.schema.json'));
const salida = 'src/app/core/menu/validators/generated/menu-mf.validator.mjs';

const declaracion =
  '// Generado por tools/generar-validadores.mjs. No editar.\n' +
  'export interface ValidadorGenerado {\n  (dato: unknown): boolean;\n  errors?: unknown;\n}\n' +
  'export declare const validate: ValidadorGenerado;\nexport default validate;\n';

const verificar = process.argv.includes('--verificar');
/** Evita falsos cambios al verificar en Windows un archivo descargado con finales de línea CRLF. */
const normalizarSaltos = (contenido) => contenido.replace(/\r\n/g, '\n');
const ajv = new Ajv2020({ allErrors: true, code: { source: true, esm: true } });
const codigo =
  '// Generado por tools/generar-validadores.mjs. No editar.\n' +
  standaloneCode(ajv, ajv.compile(esquema)) +
  '\n';
if (/\brequire\(/.test(codigo))
  throw new Error('El validador generado depende de require(): ' + salida);
const archivos = [
  [resolve(raiz, salida), codigo],
  [resolve(raiz, salida.replace(/\.mjs$/, '.d.mts')), declaracion],
];
let desactualizados = 0;
for (const [ruta, contenido] of archivos) {
  if (verificar) {
    if (!existsSync(ruta) || normalizarSaltos(readFileSync(ruta, 'utf8')) !== contenido) {
      console.error('Desactualizado: ' + ruta);
      desactualizados++;
    }
  } else {
    writeFileSync(ruta, contenido);
    console.log('Generado: ' + ruta.slice(raiz.length + 1));
  }
}
if (desactualizados) process.exit(1);
