#!/usr/bin/env python3
"""Aplica en Azure DevOps el CI/CD del Shell declarado en shell-cd.json (idempotente).

  - Crea/actualiza el CI de YAML `Angular_Conecta_Portal_Datos_Shell` (carpeta \\Conecta\\Portal\\Datos\\Shell\\CI).
  - Crea los grupos de variables (Portal Datos Shell - CI y, por ambiente, Portal Datos Shell - <Amb> y Portal Datos Shell - <Amb> DevOps):
    solo agrega claves faltantes; nunca pisa valores.
  - Crea/actualiza el task group "Portal Datos Shell - Desplegar" (descarga del artefacto + despliegue).
  - Crea/actualiza el release clásico `Angular_Conecta_Portal_Datos_Shell` con etapas Desarrollo/QA/Produccion, disparo continuo
    por rama, aprobación previa y grupos de variables por etapa.
  - Crea las suscripciones de notificación.

Uso:  AZURE_DEVOPS_TOKEN=$(az account get-access-token --resource 499b84ac-1321-427f-aa17-267ca6975798 --query accessToken -o tsv) \
        python3 pipelines/release/provision.py [--apply] [--only ci|groups|taskgroup|releases|notifications]
Sin --apply solo muestra lo que haría. Mismo estándar que Terraform_Conecta_Portal_Infraestructura/pipelines/release.
"""
import argparse, json, os, pathlib, sys, urllib.error, urllib.parse, urllib.request

HERE = pathlib.Path(__file__).resolve().parent
CFG = json.loads((HERE / 'shell-cd.json').read_text(encoding='utf-8'))
ORG = CFG['organization']
PROJECT = CFG['project']
COMP = CFG['component']
VSRM = ORG.replace('https://dev.azure.com/', 'https://vsrm.dev.azure.com/')
BASH_TASK = '6c731c3c-3c68-459a-a5c9-bde6e6595b5b'
AWS_SHELL_TASK = '3aea39d2-803c-43c7-b8d6-8e71b670f816'
TOKEN = os.environ.get('AZURE_DEVOPS_TOKEN', '')
APPLY = False


def call(method, url, body=None):
    data = None if body is None else json.dumps(body).encode()
    request = urllib.request.Request(url, data=data, method=method, headers={
        'Authorization': 'Bearer ' + TOKEN, 'Content-Type': 'application/json', 'Accept': 'application/json'})
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            raw = response.read()
            return json.loads(raw) if raw else None
    except urllib.error.HTTPError as error:
        raise SystemExit(f'{method} {url} -> {error.code}: {error.read().decode()[:800]}') from None


def api(base, path, version, **query):
    query['api-version'] = version
    return f'{base}/{urllib.parse.quote(PROJECT["name"])}/_apis/{path}?{urllib.parse.urlencode(query)}'


def write(method, url, body, what):
    print(('APLICA ' if APPLY else 'PLAN   ') + what)
    return call(method, url, body) if APPLY else None


# ---------- CI ----------
def ci_body(repository):
    return {
        'name': COMP['name'], 'path': CFG['ciFolder'], 'type': 'build', 'queueStatus': 'enabled',
        'repository': {'id': repository['id'], 'name': repository['name'], 'type': 'TfsGit',
                       'defaultBranch': CFG['ciDefaultBranch'], 'url': repository['url'], 'clean': 'false'},
        'process': {'type': 2, 'yamlFilename': COMP['yamlFilename']},
        # Disparo continuo según el YAML (settingsSourceType 2), como los demás CI del portal.
        'triggers': [{'triggerType': 'continuousIntegration', 'settingsSourceType': 2, 'batchChanges': False,
                      'branchFilters': [], 'pathFilters': [], 'maxConcurrentBuildsPerBranch': 1}],
        'variables': {}, 'tags': ['Shell'],
    }


def ci():
    repository = call('GET', api(ORG, f'git/repositories/{CFG["repository"]}', '7.1'))
    listing = call('GET', api(ORG, 'build/definitions', '7.1', name=COMP['name']))['value']
    current = next((d for d in listing if d['name'] == COMP['name']), None)
    if current is None:
        created = write('POST', api(ORG, 'build/definitions', '7.1'), ci_body(repository),
                        f'CI {CFG["ciFolder"]}\\{COMP["name"]} (nuevo, {COMP["yamlFilename"]} en {CFG["ciDefaultBranch"]})')
        return created['id'] if created else 0
    definition = call('GET', api(ORG, f'build/definitions/{current["id"]}', '7.1'))
    if definition['path'] == CFG['ciFolder'] and definition['repository'].get('defaultBranch') == CFG['ciDefaultBranch']:
        print(f'OK     CI {current["id"]} {COMP["name"]}')
        return current['id']
    definition['path'] = CFG['ciFolder']
    definition['repository']['defaultBranch'] = CFG['ciDefaultBranch']
    write('PUT', api(ORG, f'build/definitions/{current["id"]}', '7.1'), definition, f'CI {current["id"]}: carpeta y rama por defecto')
    return current['id']


# ---------- Grupos de variables ----------
def resolve_connection(value):
    """shell_aws_conexion se guarda con el ID de la conexión (como portal_aws_conexion), no con su nombre."""
    found = call('GET', api(ORG, 'serviceendpoint/endpoints', '7.1', endpointNames=value))['value']
    return found[0]['id'] if found else value


def group_values(spec, env_name, branch):
    values = {k: v.format(env=branch) for k, v in spec.get('defaults', {}).items()}
    values.update(spec.get('defaultsByEnv', {}).get(env_name, {}))
    if 'shell_aws_conexion' in values and APPLY:
        values['shell_aws_conexion'] = resolve_connection(values['shell_aws_conexion'])
    return values


def groups():
    existing = {g['name']: g for g in call('GET', api(ORG, 'distributedtask/variablegroups', '7.1'))['value']}
    ids = {}
    wanted_groups = [('ci', None, CFG['variableGroups']['ci']['name'], CFG['variableGroups']['ci'], None)]
    for env in CFG['environments']:
        for kind in ('app', 'devops'):
            spec = CFG['variableGroups'][kind]
            wanted_groups.append((kind, env, spec['nameFormat'].format(env=env['name']), spec, env))
    for kind, env, name, spec, environment in wanted_groups:
        defaults = group_values(spec, environment['name'], environment['branch']) if environment else {}
        wanted = {k: {'value': defaults.get(k, ''), 'isSecret': False} for k in spec['keys']}
        description = spec['description'].format(env=environment['name']) if environment else spec['description']
        key = ('ci', 'ci') if kind == 'ci' else (environment['name'], kind)
        group = existing.get(name)
        reference = [{'name': name, 'description': description,
                      'projectReference': {'id': PROJECT['id'], 'name': PROJECT['name']}}]
        if group is None:
            body = {'name': name, 'description': description, 'type': 'Vsts', 'variables': wanted,
                    'variableGroupProjectReferences': reference}
            created = write('POST', f'{ORG}/_apis/distributedtask/variablegroups?api-version=7.1', body,
                            f'grupo "{name}" ({len(wanted)} claves)')
            ids[key] = created['id'] if created else 0
            continue
        ids[key] = group['id']
        missing = {k: v for k, v in wanted.items() if k not in group['variables']}
        if not missing:
            print(f'OK     grupo "{name}" ({group["id"]})')
            continue
        group['variables'].update(missing)
        body = {k: group.get(k, '') for k in ('name', 'description', 'type', 'variables')}
        body['variableGroupProjectReferences'] = reference
        write('PUT', f'{ORG}/_apis/distributedtask/variablegroups/{group["id"]}?api-version=7.1', body,
              f'grupo "{name}": agrega {sorted(missing)}')
    return ids


# ---------- Task group ----------
def task(task_id, version, name, inputs, condition='succeeded()'):
    return {'task': {'id': task_id, 'versionSpec': version, 'definitionType': 'task'}, 'displayName': name,
            'inputs': inputs, 'enabled': True, 'alwaysRun': False, 'continueOnError': False,
            'timeoutInMinutes': 0, 'condition': condition, 'environment': {}}


def task_group_body():
    fetch = (HERE / 'fetch-artifact.py').read_text(encoding='utf-8')
    bootstrap = ('set -euo pipefail\nW="$AGENT_TEMPDIRECTORY/shell-release"\nrm -rf "$W" && mkdir -p "$W"\n'
                 'export SHELL_WORK="$W"\npython3 - <<\'SHELL_FETCH\'\n' + fetch + 'SHELL_FETCH\n'
                 'echo "##vso[task.setvariable variable=SHELL_WORK]$W"\n')
    tasks = [
        task(BASH_TASK, '3.*', 'Obtener y verificar el artefacto shell-dist',
             {'targetType': 'inline', 'script': bootstrap, 'failOnStderr': 'false', 'workingDirectory': ''}),
        task(AWS_SHELL_TASK, '1.*', 'Publicar en S3, aplicar Terraform e invalidar CloudFront',
             {'awsCredentials': '$(shell_aws_conexion)', 'regionName': '$(shell_aws_region)', 'scriptType': 'inline',
              'inlineScript': 'set -euo pipefail\nbash "$SHELL_WORK/artifact/control/shell-release.sh" deploy\n',
              'disableAutoCwd': 'false', 'workingDirectory': '', 'failOnStandardError': 'false', 'arguments': '', 'filePath': ''}),
        task(BASH_TASK, '3.*', 'Limpiar espacio de trabajo',
             {'targetType': 'inline', 'script': 'rm -rf "$AGENT_TEMPDIRECTORY/shell-release"\n',
              'failOnStderr': 'false', 'workingDirectory': ''}, condition='always()'),
    ]
    return {'name': CFG['taskGroup'], 'category': 'Deploy', 'friendlyName': CFG['taskGroup'],
            'description': 'Despliegue del Shell (fuente: Angular_Conecta_Portal_Datos_Shell/pipelines/release). '
                           'No editar a mano: usar provision.py.',
            'author': 'provision.py', 'iconUrl': '', 'instanceNameFormat': CFG['taskGroup'], 'runsOn': ['Agent'],
            'inputs': [], 'tasks': tasks, 'version': {'major': 1, 'minor': 0, 'patch': 0, 'isTest': False}}


def task_group():
    body = task_group_body()
    url = api(ORG, 'distributedtask/taskgroups', '7.1-preview.1')
    existing = [g for g in call('GET', url)['value'] if g['name'] == CFG['taskGroup'] and not g.get('deleted')]
    if existing:
        current = existing[0]
        body.update(id=current['id'], revision=current['revision'], version=current['version'])
        write('PUT', api(ORG, f'distributedtask/taskgroups/{current["id"]}', '7.1-preview.1'), body,
              f'task group "{CFG["taskGroup"]}" (actualiza {current["id"]})')
        return current['id']
    created = write('POST', url, body, f'task group "{CFG["taskGroup"]}" (nuevo)')
    return created['id'] if created else '00000000-0000-0000-0000-000000000000'


# ---------- Release ----------
def stage(env, rank, group_ids, tg_id):
    approver = {'id': CFG['approver']['id']}
    branch_filter = json.dumps({'sourceBranch': env['branch'], 'tags': [], 'useBuildDefinitionBranch': False,
                                'createReleaseOnBuildTagging': False})
    return {
        'id': 0, 'name': env['name'], 'rank': rank, 'owner': approver, 'variables': {},
        'variableGroups': [group_ids[(env['name'], 'app')], group_ids[(env['name'], 'devops')]],
        'conditions': [{'conditionType': 'event', 'name': 'ReleaseStarted', 'value': ''},
                       {'conditionType': 'artifact', 'name': COMP['name'], 'value': branch_filter}],
        'preDeployApprovals': {
            'approvals': [{'rank': 1, 'isAutomated': False, 'isNotificationOn': True, 'approver': approver}],
            'approvalOptions': {'requiredApproverCount': None, 'releaseCreatorCanBeApprover': True,
                                'autoTriggeredAndPreviousEnvironmentApprovedCanBeSkipped': False,
                                'enforceIdentityRevalidation': False, 'timeoutInMinutes': CFG['approvalTimeoutInMinutes'],
                                'executionOrder': 'beforeGates'}},
        'postDeployApprovals': {'approvals': [{'rank': 1, 'isAutomated': True, 'isNotificationOn': False}],
                                'approvalOptions': {'executionOrder': 'afterSuccessfulGates'}},
        'deployPhases': [{
            'name': 'Desplegar Shell', 'rank': 1, 'phaseType': 'agentBasedDeployment', 'refName': 'desplegar',
            'deploymentInput': {
                'queueId': CFG['agent']['queueId'], 'agentSpecification': {'identifier': CFG['agent']['vmImage']},
                'enableAccessToken': True, 'skipArtifactsDownload': True, 'timeoutInMinutes': CFG['agent']['timeoutInMinutes'],
                'jobCancelTimeoutInMinutes': 1, 'condition': 'succeeded()', 'demands': [], 'overrideInputs': {},
                'parallelExecution': {'parallelExecutionType': 'none'}, 'artifactsDownloadInput': {'downloadInputs': []}},
            'workflowTasks': [{'taskId': tg_id, 'version': '1.*', 'name': CFG['taskGroup'], 'definitionType': 'metaTask',
                               'enabled': True, 'alwaysRun': False, 'continueOnError': False, 'timeoutInMinutes': 0,
                               'condition': 'succeeded()', 'inputs': {}, 'environment': {}, 'overrideInputs': {}}]}],
        'environmentOptions': {'emailNotificationType': 'OnlyOnFailure', 'emailRecipients': 'release.environment.owner;release.creator',
                               'skipArtifactsDownload': True, 'timeoutInMinutes': 0, 'enableAccessToken': True,
                               'publishDeploymentStatus': True, 'badgeEnabled': False, 'autoLinkWorkItems': False,
                               'pullRequestDeploymentEnabled': False},
        'executionPolicy': {'concurrencyCount': 1, 'queueDepthCount': 1 if env['queue'] == 'latest' else 0},
        'retentionPolicy': dict(env['retention'], retainBuild=True),
        'preDeploymentGates': {'id': 0, 'gatesOptions': None, 'gates': []},
        'postDeploymentGates': {'id': 0, 'gatesOptions': None, 'gates': []},
        'schedules': [], 'demands': [], 'properties': {},
    }


def release_body(ci_id, group_ids, tg_id):
    return {
        'name': COMP['name'], 'path': CFG['releaseFolder'], 'releaseNameFormat': 'Release-$(rev:r)',
        'description': 'CD del Shell disparado por el CI Angular_Conecta_Portal_Datos_Shell. Definido en '
                       'Angular_Conecta_Portal_Datos_Shell/pipelines/release (provision.py).',
        'variables': {'shell_ci_id': {'value': str(ci_id)}},
        'variableGroups': [],
        'artifacts': [{'alias': COMP['name'], 'type': 'Build', 'isPrimary': True, 'isRetained': False,
                       'definitionReference': {
                           'definition': {'id': str(ci_id), 'name': COMP['name']},
                           'project': {'id': PROJECT['id'], 'name': PROJECT['name']},
                           'defaultVersionType': {'id': 'latestType', 'name': 'Latest'}}}],
        'triggers': [{'triggerType': 'artifactSource', 'artifactAlias': COMP['name'], 'triggerConditions': [
            {'sourceBranch': e['branch'], 'tags': [], 'useBuildDefinitionBranch': False, 'createReleaseOnBuildTagging': False}
            for e in CFG['environments'] if e.get('enabled', True)]}] if any(e['enabled'] for e in CFG['environments']) else [],
        'environments': [stage(e, i + 1, group_ids, tg_id) for i, e in enumerate(CFG['environments'])],
        'properties': {}, 'tags': ['Shell'],
    }


def release(ci_id, group_ids, tg_id):
    listing = call('GET', api(VSRM, 'release/definitions', '7.1', **{'$expand': 'environments'}))['value']
    folders = {f['path'] for f in call('GET', api(VSRM, 'release/folders', '7.1'))['value']}
    if CFG['releaseFolder'] not in folders:
        write('POST', api(VSRM, 'release/folders', '7.1'), {'path': CFG['releaseFolder']}, f'carpeta de releases {CFG["releaseFolder"]}')
    body = release_body(ci_id, group_ids, tg_id)
    current = next((d for d in listing if d['name'] == COMP['name']), None)
    if current:
        full = call('GET', api(VSRM, f'release/definitions/{current["id"]}', '7.1'))
        by_name = {e['name']: e for e in full['environments']}
        for env in body['environments']:
            if env['name'] in by_name:
                env['id'] = by_name[env['name']]['id']
        body.update(id=current['id'], revision=full['revision'])
        write('PUT', api(VSRM, 'release/definitions', '7.1'), body, f'release {COMP["name"]} (actualiza {current["id"]})')
    else:
        write('POST', api(VSRM, 'release/definitions', '7.1'), body, f'release {COMP["name"]} (nuevo)')


# ---------- Notificaciones ----------
def notifications():
    url = f'{VSRM}/_apis/notification/subscriptions?api-version=7.1'
    mine = {x['description']: x for x in call('GET', url)['value']}
    for spec in CFG.get('notifications', []):
        body = {'description': spec['description'],
                'filter': {'type': 'Expression', 'eventType': spec['eventType'],
                           'criteria': {'clauses': [{'fieldName': spec['field'], 'operator': spec['operator'],
                                                     'value': spec['value'], 'logicalOperator': '', 'index': 1}],
                                        'groups': [], 'maxGroupLevel': 0}},
                'subscriber': {'id': CFG['approver']['id']},
                'channel': {'type': 'EmailHtml', 'useCustomAddress': False},
                'scope': {'id': PROJECT['id']}}
        current = mine.get(spec['description'])
        if current:  # la lista no trae los filtros: leer la suscripción completa
            current = call('GET', f'{VSRM}/_apis/notification/subscriptions/{current["id"]}?api-version=7.1')
        clauses = ((current or {}).get('filter') or {}).get('criteria', {}).get('clauses') or []
        if current and clauses and clauses[0].get('value') == spec['value']:
            print(f'OK     notificación "{spec["description"]}"')
            continue
        if current:
            write('DELETE', f'{VSRM}/_apis/notification/subscriptions/{current["id"]}?api-version=7.1', None,
                  f'notificación "{spec["description"]}" (reemplaza {current["id"]})')
        created = write('POST', url, body, f'notificación "{spec["description"]}"')
        if APPLY and not (created or {}).get('filter', {}).get('criteria', {}).get('clauses'):
            raise SystemExit(f'La notificación "{spec["description"]}" quedó sin filtro; revisar {created and created.get("id")}')


def main():
    global APPLY
    parser = argparse.ArgumentParser()
    parser.add_argument('--apply', action='store_true')
    parser.add_argument('--only', choices=['ci', 'groups', 'taskgroup', 'releases', 'notifications'], action='append')
    args = parser.parse_args()
    APPLY = args.apply
    if not TOKEN:
        sys.exit('AZURE_DEVOPS_TOKEN requerido')
    only = set(args.only or ['ci', 'groups', 'taskgroup', 'releases', 'notifications'])
    ci_id = ci() if only & {'ci', 'releases'} else 0
    group_ids = groups() if only & {'groups', 'releases'} else {}
    tg_id = task_group() if only & {'taskgroup', 'releases'} else None
    if 'releases' in only:
        release(ci_id, group_ids, tg_id)
    if 'notifications' in only:
        notifications()


if __name__ == '__main__':
    main()
