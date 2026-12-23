# Despliegue y operación de Portal Datos

Esta guía prepara la publicación del Shell a partir del artefacto de Azure Pipelines. Se refiere a los scripts de `Desarrollo`. El acceso a Azure Repos no acredita la existencia del dominio, el release, los recursos de AWS ni una sesión de Microsoft operativa. Para trabajar en local sigue [Inicio de DATOS](inicio-datos.md).

## Arquitectura de despliegue

El diseño usa un único host para la aplicación, los remotos y las llamadas a las API. El navegador puede salir del host al seguir las redirecciones de autenticación. Coordina estos comportamientos con el equipo de plataforma antes de iniciar la entrega.

| Ruta en el host de DATOS                                       | Destino previsto                                  | Verificación                                                                                                                          |
| -------------------------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `/`, `/inicio`, `/ingresar`, `/catalogo/*` y `/aplicaciones/*` | Documento del Shell en S3 a través de CloudFront  | Las rutas de Angular admiten recarga directa. Incluye las rutas base `/catalogo` y `/aplicaciones`.                                   |
| `/remoteEntry.json` e `/importmap.json`                        | Archivos de la misma compilación que `index.html` | Respuesta JSON y caché con revalidación.                                                                                              |
| `/mf/conecta-portal-datos-login/*`                             | Origen del Login                                  | El manifiesto expone `./montar` y las imágenes se resuelven desde su remoto.                                                          |
| `/mf/administracion/*`                                         | Origen de Administración                          | La entrada de Administración apunta a `/mf/administracion/remoteEntry.json` y la URL de navegación es `/aplicaciones/administracion`. |
| `/mf/<código>/*`                                               | Origen de cada aplicación                         | Verifica el manifiesto y sus módulos en la ruta configurada para cada aplicación en Administración.                                   |
| `/datos/auth/*`                                                | Kong y proveedor de identidad                     | Ingreso por `GET`, retorno a `/inicio` y salida por `POST` con regreso a `/ingresar`.                                                 |
| `<apiBaseUrl>/shell/*`                                         | Kong y BFF de DATOS                               | Confirmar el enrutamiento hacia `/api/shell/*` del BFF y comprobar que el usuario recibe su perfil y su propio menú.                  |

Reserva la respuesta de `index.html` para las rutas de navegación. Una API o un manifiesto inexistente debe conservar su error. Una respuesta `200` que contiene HTML en lugar de JSON impide la carga del remoto.

## Antes de publicar

1. Comprueba el origen y los certificados del dominio de DATOS, los destinos del gateway y las URL de retorno registradas. Valida el cliente web `cliente-datos-web`, la audiencia `servicios-datos` y el cliente de canje `account-datos-canje` con los responsables de identidad.
2. Prepara el BFF, la credencial técnica, el MS de Administración y su base de datos. Revisa los roles del cliente de DATOS y las entradas del menú. Sustituye las URL `localhost` o `127.0.0.1` de desarrollo antes de la entrega.
3. Confirma los orígenes de Login y Administración, sus rutas en CloudFront, la política de contenido y los permisos de acceso. Verifica fuentes, marca, SVG del mapa y módulos JavaScript.
4. Revisa los [grupos y disparadores de Azure](ci-cd.md). Comprueba la distribución, el bucket, el estado de Terraform, el perfil de plataforma y la referencia al commit de infraestructura. El script espera `Terraform_Conecta_Gobierno_Datos`. El CI de Administración y API depende de `Terraform_Conecta_Datos_Administracion`.
5. Registra qué versión atiende el tráfico, qué compilación vas a publicar y qué versión puedes recuperar. Comprueba que los remotos y las API continúan siendo compatibles con ambas.

## Artefacto

[ci-manifest.mjs](../scripts/release/ci-manifest.mjs) prepara `shell-dist` desde `dist/conecta-portal-datos-shell/browser`. El identificador combina fecha UTC, siete caracteres del commit y doce de la huella del contenido.

| Contenido                                            | Uso                                                                                                                               |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `dist/`                                              | Archivos web, incluidos `index.html`, `remoteEntry.json` e `importmap.json`.                                                      |
| `control/shell-release.sh` y `control/plan-guard.py` | Publicación del artefacto y comprobación del plan.                                                                                |
| `release.json`                                       | Identificador, commit, rama, compilación, perfil, número de archivos, bytes, huella del manifiesto y hash del script de arranque. |

[fetch-artifact.py](../pipelines/release/fetch-artifact.py) verifica que el ambiente esté habilitado y comprueba la definición de CI, la rama y el resultado del build. Después descarga `shell-dist` y contrasta los metadatos con la compilación solicitada.

## Secuencia del release

El grupo de tareas ejecuta [shell-release.sh](../scripts/release/shell-release.sh) en modo `deploy` bajo la conexión de AWS del ambiente.

1. Verifica la rama y la integridad del artefacto. Inserta el hash del script de arranque en la plantilla de CSP.
2. Resuelve el repositorio de infraestructura y comprueba que el commit de Terraform pertenece a la rama del ambiente. Verifica el contexto de AWS y registra el prefijo actual de la distribución.
3. Copia los archivos a `releases/<releaseId>/`. Si el prefijo existe, compara rutas y tamaños antes de reutilizarlo. Los recursos versionados admiten caché prolongada. Los tres archivos de entrada se publican con `no-cache`.
4. Prepara `stacks/shell` y genera un plan guardado. [plan-guard.py](../scripts/release/plan-guard.py) comprueba las operaciones admitidas y la distribución. En Desarrollo también valida el comportamiento de `/datos/api/*` y trata de forma específica la [compatibilidad con rutas antiguas](gestion-de-procesos.md). Solo se aplica el plan aceptado. Los reintentos por bloqueo o plan obsoleto vuelven a generar el plan.
5. Invalida `/index.html`, `/remoteEntry.json` e `/importmap.json`. Espera la propagación y verifica el prefijo efectivo y la existencia de `index.html`. Intenta escribir el [registro de la entrega](ci-cd.md#registro-automático-del-release).

## Validación posterior

Comprueba el dominio de DATOS con una sesión nueva. Prueba ingreso, retorno, apertura directa, visibilidad según permisos y salida. Repite la entrada al portal con una segunda identidad de permisos reducidos y revisa los [criterios de aceptación](validacion-portal.md#entorno-publicado). Un `200` en el documento inicial por sí solo no demuestra que la sesión o el catálogo estén disponibles.

| Incidencia                             | Dónde revisar                                                                                                                                                        |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Falta una variable o queda un marcador | Perfil seleccionado por la rama, permisos del grupo de CI y contenido del artefacto publicado.                                                                       |
| El plan se rechaza                     | Cuenta, distribución, cambios ajenos al release, referencia de Terraform y comportamiento de las rutas. Coordina los cambios de infraestructura por su propio flujo. |
| El remoto devuelve `404` o HTML        | Ruta registrada, origen, prefijo publicado y reglas de recarga de la SPA.                                                                                            |
| La sesión vuelve al ingreso            | Estado de `/shell/ObtenerSesionActual`, retorno del proveedor, dominio y enrutamiento del gateway.                                                                   |
| Catálogo vacío o incompleto            | Cliente de roles, `CNT_SES.R`, permisos de lectura y estados de la rama.                                                                                             |
| Falla el registro al terminar          | Verifica el prefijo de la distribución y conserva la información de la ejecución antes de volver a publicar.                                                         |

## Volver atrás

Identifica la última compilación satisfactoria de la misma rama y comprueba su compatibilidad con el catálogo, los remotos y el BFF vigentes. Selecciona ese artefacto en una nueva entrega con el procedimiento de aprobación del ambiente. El script admite `deploy` y reutiliza el prefijo si coincide el inventario de archivos. Comprueba de nuevo el plan, la distribución, los archivos de entrada y los recorridos de sesión.

La reversión del Shell cambia la interfaz servida. Cualquier recuperación de datos, migraciones, clientes de identidad o versiones de los MF requiere su propio procedimiento. Deja constancia del identificador anterior, el recuperado y las comprobaciones realizadas.
