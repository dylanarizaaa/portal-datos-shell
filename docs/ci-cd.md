# Integración y entrega del Shell de Portal Datos

El [repositorio de Azure](https://dev.azure.com/interrapidisimo/IA%20-%20Conecta/_git/Angular_Conecta_Portal_Datos_Shell?version=GBDesarrollo) contiene el código en `Desarrollo`. Las definiciones de este documento describen el comportamiento de los archivos versionados. La creación de los pipelines, la autorización de los grupos y la entrega de cada entorno se verifican por separado en Azure DevOps.

## Flujo

```mermaid
flowchart TD
  A[Commit o validación de PR] --> B[Build del Shell]
  A --> C[Playwright en Chromium]
  B --> D{¿Es una PR?}
  D -->|Sí| E[Validación sin publicar shell-dist]
  D -->|No| F[shell-dist]
  F --> G[Comprobar CI, rama y resultado]
  C --> G
  G --> H[Entrega habilitada y aprobada]
  H --> I[S3, Terraform y CloudFront]
```

El manifiesto de Login procede de un repositorio independiente. El pipeline del Shell ejecuta la suite aislada `test:e2e`. El [pipeline del Login](https://dev.azure.com/interrapidisimo/IA%20-%20Conecta/_git/Angular_Conecta_Portal_Datos_Login_MF?path=/azure-pipelines.yml&version=GBDesarrollo) incluye el ensayo de integración con el Shell de `Desarrollo`. Si cambias ambos proyectos, verifica las dos versiones juntas antes de publicar.

## CI en Azure Pipelines

[azure-pipelines.yml](../azure-pipelines.yml) usa `ubuntu-24.04`, Node.js 24 y `npmAuthenticate@0` para el feed CONECTA. Agrupa cambios en `Desarrollo`, `QA` y `Produccion`. Excluye `docs/*` y `*.md` del disparador por cambios. Las validaciones de PR requieren una política de rama en Azure Repos.

| Trabajo | Comprobaciones                                                                                                                       | Resultado                                                                               |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| `Build` | `npm ci --ignore-scripts --no-audit --no-fund`, tipos, lint, formato, Karma y [compilación por rama](../scripts/release/ci-build.sh) | En ejecuciones fuera de PR prepara y publica `shell-dist` si el trabajo tiene éxito.    |
| `E2E`   | Instalación limpia, `npx playwright install --with-deps chromium` y `npm run test:e2e`                                               | Pruebas de navegador. Si fallan, intenta publicar `test-results` como `e2e-resultados`. |

Ambos trabajos son independientes. Comprueba el resultado de la ejecución completa aunque el artefacto ya esté disponible. El script de compilación también ejecuta las [pruebas de validación del plan](../scripts/release/test_plan_guard.py).

| Rama o destino de la PR | Perfil       | Plantilla                                             | Comando                |
| ----------------------- | ------------ | ----------------------------------------------------- | ---------------------- |
| `Desarrollo`            | `devops`     | [ConfigDevOps](../src/ConfigDevOps/environment.ts)    | `npm run build:devops` |
| `QA`                    | `qa`         | [QA](../src/environments/environment.qa.ts)           | `npm run build:qa`     |
| `Produccion`            | `production` | [Producción](../src/environments/environment.prod.ts) | `npm run build`        |

Para desarrollo local usa `npm run build:development`. El script de CI sustituye valores en el archivo de la rama seleccionada, por lo que debe trabajar sobre una copia de compilación descartable. Conserva los marcadores en Git. [validar-devops.mjs](../scripts/validar-devops.mjs) bloquea la entrega si queda algún marcador.

## Grupos de variables (Library)

La [definición declarativa](../pipelines/release/shell-cd.json) enumera las claves. En `Portal Datos Shell - CI` reemplaza `<ambiente>` por `desarrollo`, `qa` o `produccion`. Los valores de compilación quedan visibles en el navegador. Reserva las credenciales para los mecanismos de autenticación del agente y del backend.

| Clave                                    | Marcador        | Valor esperado                                                                                                     |
| ---------------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------ |
| `shell_url_login_mf_<ambiente>`          | `#{urlLoginMf}` | Manifiesto de Login. Ruta prevista `/mf/conecta-portal-datos-login/remoteEntry.json`.                              |
| `shell_url_api_configuracion_<ambiente>` | `#{apiBaseUrl}` | Base pública del BFF de DATOS con el prefijo de API y sin barra final. El CI la pasa a `SHELL_URL_BFF_<AMBIENTE>`. |

Cada ambiente usa además dos grupos de entrega. En sus nombres, `<Ambiente>` es `Desarrollo`, `QA` o `Produccion`.

- `Portal Datos Shell - <Ambiente>` aporta la plantilla de CSP con `sha256-__SCRIPT_HASH__` y las listas JSON `shell_allowed_ipv4_cidrs` y `shell_alarm_emails`.
- `Portal Datos Shell - <Ambiente> DevOps` contiene el interruptor `shell_habilitado`, la rama completa, la conexión y el perfil de AWS, la cuenta, el rol, la región, el bucket, la distribución, el estado de Terraform y `shell_tf_ref`. Confirma que todos los destinos pertenecen a DATOS.

## Preparar las definiciones

[provision.py](../pipelines/release/provision.py) usa la identidad que el entorno suministra en `AZURE_DEVOPS_TOKEN`. Revisa organización, proyecto, repositorio, cola y aprobador de la plantilla antes de aplicar cambios. El comando siguiente consulta Azure y presenta las operaciones previstas cuando la identidad ya está configurada.

```sh
python3 pipelines/release/provision.py
```

Sin `--apply`, la herramienta no escribe en Azure. `--only` acepta `ci`, `groups`, `taskgroup`, `releases` y `notifications`. La opción `releases` también resuelve sus dependencias. Revisa los valores de grupos existentes en Library y los destinatarios de notificaciones por separado.

## Habilitar una entrega

1. Comprueba que existe la rama objetivo, que el agente accede al feed y que los dos valores del perfil resuelven. Ejecuta CI y revisa los dos trabajos.
2. Confirma el acceso al repositorio externo `Terraform_Conecta_Gobierno_Datos`, la rama del ambiente y el contenido de `stacks/shell`. Define una referencia de Terraform verificable.
3. **Resuelve la referencia de Terraform antes de activar CD.** El valor inicial de `shell_tf_ref` es `$(Release.Artifacts.Terraform_Datos_Shell.SourceVersion)`. La función `release_body` de `provision.py` declara únicamente el artefacto de compilación del Shell. Comprueba la definición efectiva del release y configura una referencia válida de la rama del ambiente si ese alias no existe. El script verifica la pertenencia del commit a la rama.
4. Verifica el grupo de tareas `Portal Datos Shell - Desplegar`, la conexión AWS autorizada, los permisos de lectura de la compilación y el acceso del agente al token de ejecución. Comprueba la [preparación del entorno](despliegue.md).
5. La plantilla mantiene `enabled: false` en los tres ambientes. Esto excluye las ramas del disparador automático, aunque conserva sus etapas. Por separado, [fetch-artifact.py](../pipelines/release/fetch-artifact.py) exige `shell_habilitado=true` incluso para una ejecución manual. Habilita solo el ambiente aprobado y conserva la aprobación previa de la etapa.

## Registro automático del release

[shell-release.sh](../scripts/release/shell-release.sh) intenta guardar en el bucket de destino `registro/historial/<fecha>-<id>.json` y `registro/vigente.json`. Correlaciona el identificador de release con el commit, la compilación, el prefijo previo y la versión de Terraform. Un error al escribir el registro puede ocurrir después del cambio de distribución. Comprueba el prefijo efectivo y el resultado de [validación y reversión](despliegue.md#volver-atrás) antes de repetir una entrega.

El script lee el número de compilación desde `RELEASE_ARTIFACTS_ANGULAR_SHELL_BUILDNUMBER`. La plantilla usa como alias `Angular_Conecta_Portal_Datos_Shell`. Si el agente no proporciona el alias corto, `build.numero` puede quedar en `null`. Para identificar la ejecución contrasta `build.id` y el commit con `release.json` y Azure Pipelines.
