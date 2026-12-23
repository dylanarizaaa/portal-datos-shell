#!/usr/bin/env bash
# Compila el Shell con el perfil que corresponde a la rama del CI (o a la rama destino de una PR).
#   Desarrollo -> build:devops (src/ConfigDevOps/environment.ts)
#   QA         -> build:qa (src/environments/environment.qa.ts)
#   Produccion -> build (src/environments/environment.prod.ts)
# El YAML asigna a SHELL_URL_BFF_* la base pública del BFF en el origen del portal.
# El login admite URL http(s) o ruta del mismo dominio, como /mf/conecta-portal-datos-login/remoteEntry.json.
# Ambas direcciones son obligatorias. La base del BFF incluye el prefijo de la API.
set -euo pipefail

python3 -I -B scripts/release/test_plan_guard.py

if [[ "${BUILD_REASON:-}" == "PullRequest" ]]; then
  branch="${SYSTEM_PULLREQUEST_TARGETBRANCH:-}"
else
  branch="${BUILD_SOURCEBRANCH:-}"
fi
branch="${branch#refs/heads/}"

case "$branch" in
  Desarrollo)
    profile=devops
    file=src/ConfigDevOps/environment.ts
    url="${SHELL_URL_LOGIN_MF_DESARROLLO:-}"
    api="${SHELL_URL_BFF_DESARROLLO:-}"
    ;;
  QA)
    profile=qa
    file=src/environments/environment.qa.ts
    url="${SHELL_URL_LOGIN_MF_QA:-}"
    api="${SHELL_URL_BFF_QA:-}"
    ;;
  Produccion)
    profile=production
    file=src/environments/environment.prod.ts
    url="${SHELL_URL_LOGIN_MF_PRODUCCION:-}"
    api="${SHELL_URL_BFF_PRODUCCION:-}"
    ;;
  *) echo "SHELL_RAMA_NO_SOPORTADA: $branch (usar Desarrollo, QA o Produccion)" >&2; exit 1 ;;
esac

# Una variable sin definir puede llegar como macro literal "$(nombre)".
if [[ -z "$url" || "$url" == '$('* ]]; then
  echo "SHELL_URL_LOGIN_REQUERIDA: configura shell_url_login_mf para $branch." >&2
  exit 1
fi
if [[ -z "$api" || "$api" == '$('* ]]; then
  echo "SHELL_URL_BFF_REQUERIDA: configura la base pública del BFF para $branch." >&2
  exit 1
fi

# Sin comillas, barras invertidas, '&' ni '|' (delimitador de sed), y sin '//' inicial.
[[ "$url" =~ ^(https?://[A-Za-z0-9._~:/?#@%+=,-]+|/[A-Za-z0-9._~-][A-Za-z0-9._~/-]*)$ ]] || { echo 'SHELL_URL_LOGIN_INVALIDA' >&2; exit 1; }
[[ "$api" =~ ^(https?://[A-Za-z0-9._~:/%+=,-]+|/[A-Za-z0-9._~-][A-Za-z0-9._~/-]*)$ ]] || { echo 'SHELL_URL_BFF_INVALIDA' >&2; exit 1; }

# El CI quita la barra final de la base antes de escribir el archivo del perfil.
sed -i -e "s|'#{urlLoginMf}'|'${url}'|" -e "s|'#{apiBaseUrl}'|'${api%/}'|" "$file"

if [[ "$profile" == devops ]]; then
  npm run build:devops
elif [[ "$profile" == qa ]]; then
  npm run build:qa
else
  npm run build
fi

test -f dist/conecta-portal-datos-shell/browser/index.html || { echo 'SHELL_DIST_INCOMPLETO' >&2; exit 1; }
echo "##vso[task.setvariable variable=SHELL_PERFIL]$profile"
echo "Perfil compilado: $profile (rama $branch)"
