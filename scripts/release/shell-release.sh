#!/usr/bin/env bash
# CD del Shell desde el release clásico Angular_Conecta_Portal_Datos_Shell (task group "Portal Datos Shell - Desplegar").
# Se ejecuta dentro de AWSShellScript@1 con la conexión OIDC corporativa (aws-oidc-terraform-ia-automation).
#   deploy:
#     1. Verifica el artefacto shell-dist (huella del manifiesto y rama del ambiente).
#     2. Calcula shell_csp desde la plantilla del ambiente y el hash del <script> de arranque.
#     3. Obtiene el stack Terraform stacks/shell (Terraform_Conecta_Gobierno_Datos) y salta al rol de despliegue.
#     4. Sube dist a releases/<id>/ del bucket (prefijo inmutable, sin --delete; reutiliza uno idéntico).
#     5. terraform plan + control del prefijo, CSP, distribución y ruta de DATOS en DEV + apply del mismo plan.
#     6. Invalida los punteros y espera a que CloudFront propague; verifica el prefijo vigente.
#     7. Registra el release: registro/historial/<fecha>-<id>.json y registro/vigente.json en el bucket,
#        resumen completo en el log (mejor esfuerzo: un fallo del registro no revierte el despliegue).
# Las variables SHELL_* vienen de los grupos de variables del ambiente. Nunca habilita trazas de shell.
set -euo pipefail

: "${SHELL_WORK:?SHELL_WORK_REQUIRED}"
: "${SHELL_RAMA:?SHELL_RAMA_REQUIRED}"
: "${RELEASE_RELEASEID:?RELEASE_CONTEXT_REQUIRED}"
[[ "$RELEASE_RELEASEID" =~ ^[0-9]+$ ]] || { echo 'INVALID_RELEASE_ID' >&2; exit 1; }

ART="$SHELL_WORK/artifact"
DIST="$ART/dist"
TF_VERSION=1.15.8
TF_SHA256=d25ce7b6902013ad905db3d2eab0be4cd905887fe88b81a6171b8d5503c31f3d
TF_REPO_NAME=Terraform_Conecta_Gobierno_Datos

need() { local v="${!1:-}"; [[ -n "$v" ]] || { echo "SHELL_VARIABLE_REQUIRED:$1" >&2; exit 1; }; }
meta() { python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))[sys.argv[2]])' "$ART/release.json" "$1"; }

verify_artifact() {
  [[ "$(meta sourceBranch)" == "$SHELL_RAMA" ]] || { echo 'SHELL_ARTEFACTO_RAMA_NO_COINCIDE' >&2; exit 1; }
  local actual expected
  actual=$(cd "$DIST" && find . -type f -printf '%P\n' | LC_ALL=C sort | while read -r f; do printf '%s %s\n' "$(sha256sum "$f" | cut -d' ' -f1)" "$f"; done | sha256sum | cut -d' ' -f1)
  expected=$(meta manifestSha256)
  [[ "$actual" == "$expected" ]] || { echo 'SHELL_ARTEFACTO_ALTERADO' >&2; exit 1; }
  RELEASE_ID=$(meta releaseId)
  [[ "$RELEASE_ID" =~ ^shell-[0-9]{8}-[0-9a-f]{7}-[0-9a-f]{12}$ ]] || { echo 'SHELL_RELEASE_ID_INVALIDO' >&2; exit 1; }
  SCRIPT_HASH=$(meta scriptHash)
  [[ "$SCRIPT_HASH" =~ ^[A-Za-z0-9+/]{43}=$ ]] || { echo 'SHELL_SCRIPT_HASH_INVALIDO' >&2; exit 1; }
  echo "Artefacto verificado: $RELEASE_ID"
}

# shell_csp = plantilla del ambiente con __SCRIPT_HASH__ -> sha256-<hash del script de arranque>.
build_csp() {
  [[ "$SHELL_CSP_PLANTILLA" == *"'sha256-__SCRIPT_HASH__'"* ]] || { echo "SHELL_CSP_PLANTILLA_SIN_MARCADOR: debe contener 'sha256-__SCRIPT_HASH__'" >&2; exit 1; }
  [[ "$SHELL_CSP_PLANTILLA" != *unsafe-eval* ]] || { echo 'SHELL_CSP_UNSAFE_EVAL_PROHIBIDO' >&2; exit 1; }
  SHELL_CSP="${SHELL_CSP_PLANTILLA//__SCRIPT_HASH__/$SCRIPT_HASH}"
}

fetch_terraform_source() {
  local org="${SYSTEM_TEAMFOUNDATIONCOLLECTIONURI:-$SYSTEM_COLLECTIONURI}"
  org="${org%/}"; org="${org/\/\/vsrm./\/\/}"
  TF_SRC="$SHELL_WORK/tf-source"
  rm -rf "$TF_SRC"
  git -c "http.extraheader=Authorization: Bearer ${SYSTEM_ACCESSTOKEN:?SYSTEM_ACCESSTOKEN_REQUIRED}" \
    clone --quiet "$org/${SYSTEM_TEAMPROJECTID:?}/_git/$TF_REPO_NAME" "$TF_SRC"
  # La referencia es un commit o una rama. El clon solo crea la rama por defecto del repositorio, y
  # `checkout --detach <rama>` falla con la resolución automática de git si esa rama solo existe en origin:
  # una rama se resuelve contra origin.
  local ref="$SHELL_TF_REF" target
  if git -C "$TF_SRC" rev-parse --verify --quiet "refs/remotes/origin/${ref}^{commit}" > /dev/null; then
    target="refs/remotes/origin/${ref}"
  else
    target="$ref"
  fi
  git -C "$TF_SRC" checkout --quiet --detach "$target"
  # Solo código ya integrado (revisado por PR) en la rama de larga vida del ambiente: Desarrollo, QA o
  # Produccion (SHELL_RAMA). Nunca main.
  local rama_ambiente="${SHELL_RAMA#refs/heads/}"
  git -C "$TF_SRC" merge-base --is-ancestor HEAD "origin/$rama_ambiente" \
    || { echo "SHELL_TF_REF_NO_ESTA_EN_${rama_ambiente^^}" >&2; exit 1; }
  TF_COMMIT=$(git -C "$TF_SRC" rev-parse HEAD)
  echo "Terraform stacks/shell en ${TF_COMMIT:0:12}"
}

install_terraform() {
  local bin="$SHELL_WORK/tf"
  mkdir -p "$bin"
  curl -fsSLo "$bin/terraform.zip" --proto '=https' --tlsv1.2 "https://releases.hashicorp.com/terraform/${TF_VERSION}/terraform_${TF_VERSION}_linux_amd64.zip"
  printf '%s  %s\n' "$TF_SHA256" "$bin/terraform.zip" | sha256sum --check --strict -
  unzip -oq "$bin/terraform.zip" -d "$bin"
  export PATH="$bin:$PATH"
}

# Sube dist a un prefijo inmutable. Un prefijo existente solo se reutiliza si es idéntico (mismos archivos y tamaños).
publish_release() {
  local dest="s3://$SHELL_BUCKET_WEB/releases/$RELEASE_ID" local_list remote_list
  local_list=$(cd "$DIST" && find . -type f -printf '%P %s\n' | LC_ALL=C sort)
  if [[ "$(aws s3api list-objects-v2 --bucket "$SHELL_BUCKET_WEB" --prefix "releases/$RELEASE_ID/" --max-keys 1 --query KeyCount --output text)" != 0 ]]; then
    remote_list=$(aws s3 ls "$dest/" --recursive | awk -v p="releases/$RELEASE_ID/" '{k=$4; sub("^" p, "", k); print k, $3}' | LC_ALL=C sort)
    [[ "$local_list" == "$remote_list" ]] || { echo "SHELL_PREFIJO_EXISTENTE_DISTINTO: releases/$RELEASE_ID" >&2; exit 1; }
    echo "Prefijo releases/$RELEASE_ID ya publicado e idéntico; se reutiliza."
    return 0
  fi
  local cp=(--only-show-errors --recursive)
  # 1. Archivos con hash: inmutables.
  aws s3 cp "$DIST" "$dest" "${cp[@]}" --exclude '*' --include '*.js' --include '*.css' --include 'media/*' \
    --cache-control 'public,max-age=31536000,immutable'
  # 2. Recursos públicos sin hash: caché moderada.
  [[ ! -d "$DIST/fonts" ]] || aws s3 cp "$DIST/fonts" "$dest/fonts" "${cp[@]}" --cache-control 'public,max-age=86400'
  [[ ! -d "$DIST/brand" ]] || aws s3 cp "$DIST/brand" "$dest/brand" "${cp[@]}" --cache-control 'public,max-age=86400' --content-type 'image/svg+xml'
  [[ ! -f "$DIST/3rdpartylicenses.txt" ]] || aws s3 cp "$DIST/3rdpartylicenses.txt" "$dest/3rdpartylicenses.txt" --only-show-errors --cache-control 'public,max-age=86400'
  # 3. Punteros: sin caché y al final, para que el prefijo no sea utilizable a medias.
  for f in remoteEntry.json importmap.json; do
    aws s3 cp "$DIST/$f" "$dest/$f" --only-show-errors --cache-control no-cache --content-type application/json
  done
  aws s3 cp "$DIST/index.html" "$dest/index.html" --only-show-errors --cache-control no-cache --content-type 'text/html; charset=utf-8'
  # Verificación: mismos archivos que los locales (los no cubiertos arriba, como *.txt o *.ico, se completan sin sobrescribir).
  aws s3 sync "$DIST" "$dest" --only-show-errors --size-only --cache-control 'public,max-age=86400' > /dev/null
  remote_list=$(aws s3 ls "$dest/" --recursive | awk -v p="releases/$RELEASE_ID/" '{k=$4; sub("^" p, "", k); print k, $3}' | LC_ALL=C sort)
  [[ "$local_list" == "$remote_list" ]] || { echo 'SHELL_PUBLICACION_INCOMPLETA' >&2; exit 1; }
  echo "Publicado releases/$RELEASE_ID: $(wc -l <<< "$local_list" | tr -d ' ') archivos"
}

plan_and_apply() {
  local pkg="$1"
  : > "$pkg/tf.log"; rm -f "$pkg/plan.bin"
  terraform -chdir="$pkg" plan -input=false -lock-timeout=300s -no-color -var-file=shell.tfvars.json -out=plan.bin 2>&1 | tee -a "$pkg/tf.log" || return 1
  terraform -chdir="$pkg" show -json plan.bin | SHELL_RAMA="$SHELL_RAMA" SHELL_DISTRIBUTION_ID="$SHELL_DISTRIBUTION_ID" python3 -I -B "$ART/control/plan-guard.py" || { echo 'PLAN_CHECK_FAILED' >> "$pkg/tf.log"; return 1; }
  terraform -chdir="$pkg" apply -input=false -lock-timeout=300s -no-color plan.bin 2>&1 | tee -a "$pkg/tf.log" || return 1
}

terraform_shell() {
  local pkg="$SHELL_WORK/tf-shell" attempt max="${SHELL_TF_LOCK_ATTEMPTS:-6}" wait_s="${SHELL_TF_LOCK_WAIT:-30}"
  rm -rf "$pkg"; mkdir -p "$pkg"
  cp "$TF_SRC"/stacks/shell/*.tf "$TF_SRC"/stacks/shell/*.js "$TF_SRC"/stacks/shell/.terraform.lock.hcl "$pkg/"
  printf 'bucket = "%s"\nkey = "%s"\nregion = "%s"\nencrypt = true\nuse_lockfile = true\n' \
    "$SHELL_TFSTATE_BUCKET" "$SHELL_TFSTATE_KEY" "$TARGET_REGION" > "$pkg/backend.hcl"
  SHELL_RELEASE_PREFIX="releases/$RELEASE_ID" SHELL_CSP="$SHELL_CSP" python3 - "$pkg/shell.tfvars.json" <<'PY'
import json, os, sys
e = os.environ
vars_ = {'release_prefix': e['SHELL_RELEASE_PREFIX'], 'shell_csp': e['SHELL_CSP'],
         'allowed_ipv4_cidrs': json.loads(e['SHELL_ALLOWED_IPV4_CIDRS']),
         'alarm_emails': json.loads(e['SHELL_ALARM_EMAILS'])}
if not isinstance(vars_['allowed_ipv4_cidrs'], list) or not isinstance(vars_['alarm_emails'], list):
    raise SystemExit('SHELL_VARIABLES_JSON_INVALIDAS: shell_allowed_ipv4_cidrs y shell_alarm_emails deben ser listas JSON')
open(sys.argv[1], 'w').write(json.dumps(vars_, sort_keys=True))
PY
  terraform -chdir="$pkg" init -reconfigure -lockfile=readonly -input=false -no-color -backend-config=backend.hcl
  # Varios releases pueden coincidir sobre el mismo estado: se reintenta plan+apply solo ante choque de lock.
  for attempt in $(seq 1 "$max"); do
    if plan_and_apply "$pkg"; then return 0; fi
    if ! grep -qE 'Error acquiring the state lock|Saved plan is stale' "$pkg/tf.log"; then
      echo 'TERRAFORM_FAILED stack=shell (no es un choque de lock; no se reintenta)' >&2; return 1
    fi
    if [[ "$attempt" -lt "$max" ]]; then
      echo "##[warning]Estado del Shell bloqueado por otro despliegue; reintento $((attempt + 1))/$max en ${wait_s}s"
      sleep "$wait_s"
    fi
  done
  echo "TERRAFORM_LOCK_TIMEOUT stack=shell tras $max intentos" >&2
  return 1
}

# Prefijo S3 (sin barra inicial) que sirve hoy la distribución.
current_prefix() {
  local path
  path=$(aws cloudfront get-distribution-config --id "$SHELL_DISTRIBUTION_ID" --query "DistributionConfig.Origins.Items[?Id=='shell'].OriginPath | [0]" --output text)
  echo "${path#/}"
}

post_deploy() {
  local prefix path
  prefix="releases/$RELEASE_ID"
  path="/$(current_prefix)"
  [[ "$path" == "/$prefix" ]] || { echo "SHELL_ORIGIN_PATH_INESPERADO: $path" >&2; exit 1; }
  local inv
  inv=$(aws cloudfront create-invalidation --distribution-id "$SHELL_DISTRIBUTION_ID" \
    --paths /index.html /remoteEntry.json /importmap.json --query Invalidation.Id --output text)
  INVALIDATION_ID="$inv"
  aws cloudfront wait invalidation-completed --distribution-id "$SHELL_DISTRIBUTION_ID" --id "$inv"
  aws cloudfront wait distribution-deployed --id "$SHELL_DISTRIBUTION_ID"
  aws s3api head-object --bucket "$SHELL_BUCKET_WEB" --key "$prefix/index.html" > /dev/null
  echo "Shell vigente: $prefix (invalidación $inv completada)"
}

# Registro automático del release: quién, cuándo, qué commit/build, qué prefijo reemplazó y con qué Terraform.
# Quedan dos copias en el bucket (fuera de releases/<id>/, que es lo único que sirve CloudFront):
#   registro/historial/<AAAAMMDDTHHMMSSZ>-<id>.json   uno por despliegue, nunca se sobrescribe
#   registro/vigente.json                             el último despliegue aplicado
registrar_release() {
  local registro="$SHELL_WORK/registro.json" ts
  ts=$(date -u +%Y%m%dT%H%M%SZ)
  SHELL_DEPLOYED_AT="$ts" python3 - "$registro" <<'PY'
import json, os, sys
e = os.environ
meta = json.load(open(os.path.join(e['SHELL_WORK'], 'artifact', 'release.json')))
registro = {
    'releaseId': meta['releaseId'],
    'prefix': 'releases/' + meta['releaseId'],
    'previousPrefix': e.get('SHELL_PREVIOUS_PREFIX') or None,
    'desplegadoUtc': e['SHELL_DEPLOYED_AT'],
    'commit': meta['commit'],
    'rama': meta['sourceBranch'],
    'perfil': meta.get('perfil'),
    'build': {'id': meta['buildId'], 'numero': e.get('SHELL_BUILD_NUMBER') or None},
    'artefacto': {'archivos': meta['archivos'], 'bytes': meta['bytes'], 'manifestSha256': meta['manifestSha256'],
                  'scriptHash': meta['scriptHash']},
    'terraform': {'repositorio': e['TF_REPO_NAME'], 'ref': e['SHELL_TF_REF'], 'commit': e['TF_COMMIT'],
                  'estado': e['SHELL_TFSTATE_KEY']},
    'azureDevOps': {'release': e.get('RELEASE_RELEASENAME') or None,
                    'releaseId': int(e['RELEASE_RELEASEID']), 'ambiente': e.get('RELEASE_ENVIRONMENTNAME'),
                    'intento': int(e.get('RELEASE_ATTEMPTNUMBER') or 1),
                    'solicitadoPor': e.get('RELEASE_DEPLOYMENT_REQUESTEDFOR') or None,
                    'url': e.get('RELEASE_RELEASEWEBURL') or None},
    'cloudfront': {'distribucion': e['SHELL_DISTRIBUTION_ID'], 'invalidacion': e.get('INVALIDATION_ID') or None},
}
open(sys.argv[1], 'w', encoding='utf-8').write(json.dumps(registro, indent=2, ensure_ascii=False) + '\n')
PY
  local destino="s3://$SHELL_BUCKET_WEB/registro"
  aws s3 cp "$registro" "$destino/historial/${ts}-${RELEASE_ID}.json" --only-show-errors --content-type application/json --cache-control no-store
  aws s3 cp "$registro" "$destino/vigente.json" --only-show-errors --content-type application/json --cache-control no-store
  echo "Registro: $destino/vigente.json (copia en historial/${ts}-${RELEASE_ID}.json)"
  cat "$registro"
}

case "${1:-}" in
deploy)
  for key in $(compgen -e); do case "$key" in TF_VAR_*|TF_CLI_ARGS*|TF_WORKSPACE|TF_DATA_DIR|TF_CLI_CONFIG_FILE|AWS_ENDPOINT_URL*) unset "$key";; esac; done
  for v in SHELL_CUENTA_AWS SHELL_AWS_REGION SHELL_ROL_DEPLOY SHELL_PLATAFORMA_PERFIL SHELL_BUCKET_WEB SHELL_DISTRIBUTION_ID \
           SHELL_TFSTATE_BUCKET SHELL_TFSTATE_KEY SHELL_TF_REF SHELL_CSP_PLANTILLA SHELL_ALLOWED_IPV4_CIDRS SHELL_ALARM_EMAILS; do need "$v"; done
  [[ "$SHELL_BUCKET_WEB" == "conecta-portal-datos-shell-web-${SHELL_CUENTA_AWS}-${SHELL_AWS_REGION}" ]] || { echo 'SHELL_BUCKET_AMBIENTE_NO_COINCIDE' >&2; exit 1; }
  verify_artifact
  build_csp
  fetch_terraform_source
  export CONTROL_ROOT="$TF_SRC" PLATFORM_PATH="$SHELL_PLATAFORMA_PERFIL" EXPECTED_AWS_REGION="$SHELL_AWS_REGION"
  export EXPECTED_TARGET_ACCOUNT_ID="$SHELL_CUENTA_AWS" EXPECTED_DEPLOY_ROLE_NAME="$SHELL_ROL_DEPLOY"
  export BUILD_BUILDID="$RELEASE_RELEASEID"   # nombre de la sesión de rol: conecta-portal-datos-<id del release>
  source "$TF_SRC/scripts/aws-deploy-context.sh"
  test "$TARGET_ACCOUNT_ID" = "$SHELL_CUENTA_AWS" || { echo 'SHELL_CUENTA_PERFIL_NO_COINCIDE' >&2; exit 1; }
  install_terraform
  SHELL_PREVIOUS_PREFIX=$(current_prefix)
  export SHELL_PREVIOUS_PREFIX
  publish_release
  terraform_shell
  post_deploy
  export TF_REPO_NAME TF_COMMIT INVALIDATION_ID RELEASE_ID
  export SHELL_BUILD_NUMBER="${RELEASE_ARTIFACTS_ANGULAR_SHELL_BUILDNUMBER:-}"
  registrar_release || echo '##[warning]El despliegue terminó bien, pero no se pudo escribir el registro del release; regístralo a mano.'
  echo "##vso[task.setvariable variable=ShellReleaseId]$RELEASE_ID"
  ;;
*)
  echo 'uso: shell-release.sh deploy' >&2; exit 2;;
esac
