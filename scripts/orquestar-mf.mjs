/** @file Inicia el Shell con el único MF indicado, sin escribir configuración en el proyecto. */
import { spawnSync } from 'node:child_process';
import { MODULO_EXPUESTO } from '@inter/mf-contrato';

const [puerto, ...extras] = process.argv.slice(2);
if (!/^[1-9]\d{0,4}$/.test(puerto) || Number(puerto) > 65535 || extras.length) {
  console.error('Indica solo el puerto del MF. Ejemplo: npm run start:mf -- 4313');
  process.exit(1);
}

const url = `http://127.0.0.1:${puerto}/remoteEntry.json`;
let manifiesto;
try {
  const respuesta = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(5000) });
  if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
  manifiesto = await respuesta.json();
} catch {
  console.error(
    `No se pudo leer ${url}. Inicia el MF y comprueba su puerto antes de ejecutar el Shell.`,
  );
  process.exit(1);
}

const nombre = manifiesto?.name;
if (
  typeof nombre !== 'string' ||
  !nombre.trim() ||
  !Array.isArray(manifiesto.exposes) ||
  !manifiesto.exposes.some((entrada) => entrada?.key === MODULO_EXPUESTO)
) {
  console.error(`El manifiesto ${url} debe tener un nombre y exponer ${MODULO_EXPUESTO}.`);
  process.exit(1);
}

const codigo = nombre.toLowerCase().replace(/^conecta-portal-datos-/, '');
const id =
  /^[a-z][a-z0-9-]*$/.test(codigo) && codigo !== 'desarrollo-local' ? codigo : `mf-${puerto}`;
const etiqueta = codigo.charAt(0).toUpperCase() + codigo.slice(1).replaceAll('-', ' ');
console.log(`Orquestación local de ${nombre} en /aplicaciones/${id}`);

const resultado = spawnSync(
  process.execPath,
  [
    'node_modules/@angular/cli/bin/ng.js',
    'serve',
    '--configuration=mf-local',
    `--define=MF_LOCAL=${JSON.stringify({ id, etiqueta, url })}`,
  ],
  { stdio: 'inherit' },
);
process.exitCode = resultado.status ?? 1;
