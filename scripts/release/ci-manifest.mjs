/**
 * @file Prepara `shell-dist` con la compilación, los controles de despliegue y `release.json`.
 * La identidad de la entrega combina la fecha UTC, el commit y los primeros doce caracteres del
 * SHA-256 del manifiesto ordenado por ruta. El proceso elimina y vuelve a crear la carpeta de salida.
 *
 * @example
 * node scripts/release/ci-manifest.mjs dist/conecta-portal-datos-shell/browser carpeta-de-salida
 */
import { createHash } from 'node:crypto';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

const [origenArg, salidaArg] = process.argv.slice(2);
if (!origenArg || !salidaArg) {
  console.error('Uso: ci-manifest.mjs <dist/conecta-portal-datos-shell/browser> <salida>');
  process.exit(2);
}
const origen = resolve(origenArg);
const salida = resolve(salidaArg);
const env = process.env;
const commit = env.BUILD_SOURCEVERSION ?? '';
if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error('SHELL_COMMIT_INVALIDO');

for (const requerido of ['index.html', 'remoteEntry.json', 'importmap.json']) {
  if (!existsSync(join(origen, requerido)))
    throw new Error(`SHELL_DIST_INCOMPLETO: falta ${requerido}`);
}

/**
 * Enumera los archivos del árbol de distribución para calcular su huella.
 *
 * @param {string} dir Directorio que se recorrerá de forma recursiva.
 * @returns {string[]} Rutas de los archivos encontrados.
 * @throws Si detecta un enlace simbólico dentro del árbol.
 */
function archivos(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const ruta = join(dir, e.name);
    if (e.isSymbolicLink()) throw new Error(`SHELL_DIST_SYMLINK: ${ruta}`);
    return e.isDirectory() ? archivos(ruta) : [ruta];
  });
}

const lista = archivos(origen)
  .map((ruta) => relative(origen, ruta).split(sep).join('/'))
  .sort();
const manifiesto =
  lista
    .map(
      (r) =>
        `${createHash('sha256')
          .update(readFileSync(join(origen, r)))
          .digest('hex')} ${r}`,
    )
    .join('\n') + '\n';
const huella = createHash('sha256').update(manifiesto).digest('hex').slice(0, 12);

const html = readFileSync(join(origen, 'index.html'), 'utf8');
/**
 * Identifica el script de arranque cuyo hash exige la CSP y excluye la configuración de
 * `es-module-shims`.
 */
const enLinea = [...html.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/gi)].filter(
  (m) => !/type\s*=\s*["']esms-options["']/i.test(m[1]),
);
if (enLinea.length !== 1)
  throw new Error(`SHELL_SCRIPT_ARRANQUE: se esperaba 1 script en línea y hay ${enLinea.length}`);
const scriptHash = createHash('sha256').update(enLinea[0][2], 'utf8').digest('base64');

const fecha = new Date().toISOString().slice(0, 10).replaceAll('-', '');
const releaseId = `shell-${fecha}-${commit.slice(0, 7)}-${huella}`;

rmSync(salida, { recursive: true, force: true });
mkdirSync(salida, { recursive: true });
cpSync(origen, join(salida, 'dist'), { recursive: true });
mkdirSync(join(salida, 'control'));
for (const f of ['shell-release.sh', 'plan-guard.py']) {
  const destino = join(salida, 'control', f);
  cpSync(join('scripts', 'release', f), destino);
}

const meta = {
  releaseId,
  commit,
  sourceBranch: env.BUILD_SOURCEBRANCH ?? '',
  buildId: Number(env.BUILD_BUILDID ?? 0),
  perfil: env.SHELL_PERFIL ?? '',
  archivos: lista.length,
  bytes: lista.reduce((n, r) => n + statSync(join(origen, r)).size, 0),
  manifestSha256: createHash('sha256').update(manifiesto).digest('hex'),
  scriptHash,
};
writeFileSync(join(salida, 'release.json'), JSON.stringify(meta, null, 2) + '\n');
console.log(JSON.stringify(meta));
