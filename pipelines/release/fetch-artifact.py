"""Paso 1 del task group `Portal Datos Shell - Desplegar` (release clásico Angular_Conecta_Portal_Datos_Shell).

Descarga el artefacto `shell-dist` del build que disparó el release (BUILD_BUILDID), comprueba que
salió del CI esperado, de la rama del ambiente y con éxito, y lo extrae en SHELL_WORK/artifact.
La verificación de la huella del manifiesto la hace shell-release.sh con los archivos extraídos.

Este archivo es la fuente: `pipelines/release/provision.py` lo incrusta como script inline en el task
group (el artefacto, y con él shell-release.sh, aún no existe cuando corre).
"""
import io, json, os, pathlib, re, urllib.error, urllib.parse, urllib.request, zipfile

env = os.environ
if env.get('SHELL_HABILITADO', '').lower() != 'true':
    raise SystemExit('SHELL_AMBIENTE_NO_HABILITADO: el grupo de variables del ambiente tiene shell_habilitado != true')
branch = env['SHELL_RAMA']
if not re.fullmatch(r'refs/heads/(Desarrollo|QA|Produccion)', branch):
    raise SystemExit('SHELL_RAMA_INVALIDA')
# En releases clásicos SYSTEM_COLLECTIONURI apunta a vsrm.dev.azure.com; las APIs de build viven en dev.azure.com.
org = (env.get('SYSTEM_TEAMFOUNDATIONCOLLECTIONURI') or env['SYSTEM_COLLECTIONURI']).rstrip('/').replace('://vsrm.', '://')
project = env['SYSTEM_TEAMPROJECTID']
token = env.get('SYSTEM_ACCESSTOKEN') or ''
if not token:
    raise SystemExit('SHELL_TOKEN_REQUERIDO: habilita "Allow scripts to access the OAuth token" en el job')
work = pathlib.Path(env['SHELL_WORK'])
definition = env['SHELL_CI_ID']
build_id = env['BUILD_BUILDID']


def call(url, raw=False):
    request = urllib.request.Request(url, headers={'Authorization': 'Bearer ' + token, 'Accept': 'application/json'})
    try:
        with urllib.request.urlopen(request, timeout=120) as response:
            return response.read() if raw else json.load(response)
    except urllib.error.HTTPError as error:
        raise SystemExit(f'SHELL_AZURE_API_ERROR {error.code} {url.split("?")[0]}') from None


def api(path, **query):
    query['api-version'] = '7.1'
    return f'{org}/{project}/_apis/{path}?{urllib.parse.urlencode(query)}'


build = call(api(f'build/builds/{build_id}'))
if (str(build['definition']['id']) != str(definition) or build.get('sourceBranch') != branch
        or build.get('status') != 'completed' or build.get('result') != 'succeeded'):
    raise SystemExit(f'SHELL_BUILD_INVALIDO: build {build.get("id")} definición {build["definition"]["id"]} '
                     f'rama {build.get("sourceBranch")} resultado {build.get("result")}')
artifact = call(api(f'build/builds/{build["id"]}/artifacts', artifactName='shell-dist'))
payload = zipfile.ZipFile(io.BytesIO(call(artifact['resource']['downloadUrl'], raw=True)))
target = work / 'artifact'
target.mkdir(parents=True)
for member in payload.infolist():
    name = member.filename
    if member.is_dir():
        continue
    if not name.startswith('shell-dist/') or '..' in pathlib.PurePosixPath(name).parts:
        raise SystemExit(f'SHELL_ARTEFACTO_RUTA_INVALIDA: {name}')
    destination = target / name[len('shell-dist/'):]
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_bytes(payload.read(member))
meta = json.loads((target / 'release.json').read_text())
if meta.get('buildId') != build['id'] or meta.get('commit') != build['sourceVersion']:
    raise SystemExit('SHELL_ARTEFACTO_NO_CORRESPONDE_AL_BUILD')
print(json.dumps({'rama': branch, 'build': build['buildNumber'], 'commit': meta['commit'][:12],
                  'release': meta['releaseId'], 'archivos': meta['archivos']}, indent=2))
