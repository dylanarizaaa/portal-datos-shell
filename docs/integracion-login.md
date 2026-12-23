# Integración pública del MF Login

## Alcance actual

La ruta `/ingresar` carga `conecta-portal-datos-login` mediante Native Federation y el contrato instalado `@inter/mf-contrato`. Su `./montar` arranca la aplicación Angular con el mapa de Colombia y la acción de Microsoft. La selección de tema del Login es local a cada montaje. El Shell proporciona contenedor, contexto, tema y estados de carga/error con reintento.

`/inicio` representa la pantalla inicial del portal y es el retorno de Kong después del ingreso. Tanto `/inicio` como `/` entran al layout protegido después de confirmar la sesión con el BFF. `/ingresar` es público. Si el BFF confirma una sesión activa, `ingresoGuard` dirige al usuario a Inicio sin montar el Login. Ante un 401 del área privada, el Shell muestra el ingreso sin repetir la consulta de sesión. Si el BFF falla al abrir el ingreso directamente, la pantalla de acceso sigue disponible.

El botón de Microsoft inicia una navegación del documento a `/datos/auth/login`. La siguiente secuencia describe el contrato previsto con la infraestructura de DATOS. La configuración real del cliente, del proveedor de identidad y de las rutas del gateway se debe verificar en el dominio de entrega.

```mermaid
sequenceDiagram
  autonumber
  participant N as Navegador
  participant S as Shell (CloudFront)
  participant L as MF Login
  participant K as Kong
  participant KC as Keycloak
  participant E as Entra ID
  N->>S: GET /inicio
  S->>K: GET {apiBaseUrl}/shell/ObtenerSesionActual
  K-->>S: 401 (sin sesión)
  S->>L: /ingresar: monta conecta-portal-datos-login
  N->>K: clic → GET /datos/auth/login (ruta inter-login-conecta-portal-datos-shell)
  K-->>N: 302 a Keycloak (PKCE, kc_idp_hint=samlentraid)
  N->>KC: autorización
  KC->>E: SAML (MFA)
  E-->>KC: aserción con grupos
  KC-->>N: 302 a /datos/auth/login?code=…
  N->>K: code
  K->>KC: canje del código
  K-->>N: Set-Cookie __Host-datos y 302 /inicio
  N->>S: GET /inicio
  S->>K: GET {apiBaseUrl}/shell/ObtenerSesionActual (cookie)
  K-->>S: 200 perfil (canje a servicios-datos)
```

## Organización

| Archivo o ámbito                                                       | Responsabilidad                                                                    |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `features/acceso/pages/acceso-page`                                    | Única page anfitriona del módulo público; no reproduce el contenido del MF         |
| `features/acceso/constants/mf-acceso.constants.ts`                     | Definición del remoto desde el ambiente compilado, independiente del catálogo      |
| `core/microfrontends/ciclo-de-vida/services/orquestador-mf.service.ts` | Un único ciclo de activación para definiciones públicas o procedentes del catálogo |
| `features/microfrontend/pages/microfrontend-page`                      | Resuelve la definición de negocio con `CatalogoMfService` antes de sincronizar     |
| `app.routes.ts`                                                        | Alojamiento público fuera del layout y ruta de retorno dentro del portal           |
| `src/environments` y `src/ConfigDevOps`                                | URL pública del remoto por los perfiles de desarrollo, QA, producción y DevOps     |

`sincronizar(definicion, rutaActual, contenedor, tema)` recibe una `DefinicionMf` resuelta. Una definición ausente o inactiva revoca la activación previa y produce NoDisponible sin descargar. La identidad incluye ID, URL, prefijo y contenedor: cambiar la entrega o el prefijo crea otra instancia. Ruta/tema de la misma entrega actualizan la existente sin remontar.

El orquestador conserva validación de menú/export, primera actualización síncrona antes de habilitar capacidades, revocación inmediata, limpieza idempotente y liberación de montajes tardíos. El login no exporta menú ni consume capacidades globales; utiliza el contexto para su tema. No se modifica el paquete del contrato ni se añaden campos de sesión.

## Configuración y ejecución

El [ambiente local](../src/environments/environment.development.ts) usa `http://127.0.0.1:4312/remoteEntry.json` para Login y `https://localhost:7300/api` para el BFF. El puerto `4313` pertenece a Administración. La [prueba de un MF por puerto](inicio-datos.md#probar-un-mf-sin-bff-ni-login) funciona sin Login ni BFF.

1. Desde `Angular_Conecta_Portal_Datos_Login_MF` ejecuta `npm start`. Para servir los archivos compilados puedes usar `npm run build:development` seguido de `npm run preview` en el repositorio de Login. Ambos servidores usan el puerto `4312`, así que elige uno.
2. Desde `Angular_Conecta_Portal_Datos_Shell` ejecuta `npm start` en otra terminal.
3. Abre http://127.0.0.1:4210/ingresar. Con una sesión confirmada, el guard devuelve al usuario a Inicio. Para ver el Login de forma independiente abre http://127.0.0.1:4312/. Para recorrer el montaje dentro del Shell sin modificar la sesión, usa la prueba integrada.

En local el servidor Angular no procesa el inicio de sesión de Kong. Para el despliegue se prevé `/mf/conecta-portal-datos-login/remoteEntry.json` en el mismo host. El Login se resuelve por `urlLoginMf` y queda fuera del catálogo.

### Perfiles y sustitución en CI

- El desarrollo usa `environment.development.ts` con el Login local en `4312` y el BFF en `7300`.
- QA y producción usan `environment.qa.ts` y `environment.prod.ts` con marcadores para las URL del ambiente.
- El perfil DevOps usa `src/ConfigDevOps/environment.ts` con `#{urlLoginMf}` y `#{apiBaseUrl}`. El CI toma los valores del grupo `Portal Datos Shell - CI`.

Los comandos npm run build:development, npm run build:qa, npm run build y npm run build:devops seleccionan esos perfiles. La comprobación scripts/validar-devops.mjs se ejecuta antes de los builds de QA, producción y DevOps; un marcador sin sustituir impide compilar. Los objetos de ambiente contienen valores simples, sin nulos ni conversiones de tipos. La definición del login siempre procede del ambiente compilado. Editar la plantilla después del build no modifica el JavaScript publicado.

Las conexiones y variables del pipeline real deben enlazarse en DevOps. Un ng build directo omite este guard; los comandos de entrega son los scripts npm documentados.

## Verificación

Desde la carpeta del Shell, con ambos repositorios instalados y el puerto `4410` libre, ejecuta lo siguiente.

```sh
npm run typecheck
npm run lint
npm test
npx playwright install chromium
npm --prefix ../Angular_Conecta_Portal_Datos_Login_MF run build:development
npm run test:login
```

El archivo [login.spec.ts](../e2e/integracion-login/login.spec.ts) lee `dist/conecta-portal-datos-login-mf/browser/remoteEntry.json` en el repositorio hermano. Playwright inicia el Shell en `4410`, entrega el artefacto de Angular por interceptación de red y simula la navegación a Kong. Puedes dejar apagados los dos servidores locales de desarrollo y la API.

El recorrido cubre escritorio y móvil, temas, carga de recursos, reintento, cambios de contexto, desmontaje y retorno a `/inicio`. La [validación del portal](validacion-portal.md) distingue estas comprobaciones del ingreso real con Microsoft, la cookie y el cierre en el gateway.

## Sesión y acceso a aplicaciones

- El guard del layout (`sesionShellGuard`) consulta `GET <apiBaseUrl>/shell/ObtenerSesionActual` mediante `SesionShellService`. Comparte la solicitud inicial y mantiene el perfil confirmado en memoria. Ante `401` lleva a `/ingresar`. Ante un error del servicio presenta un estado recuperable fuera del layout privado.
- El guard de `/aplicaciones/:mfId` consulta las definiciones del catálogo autorizado. Una URL directa espera la carga inicial si hace falta. Una navegación con el catálogo vigente reutiliza el mismo árbol. Un ID ausente o inactivo lleva al estado «Aplicación no disponible» antes de descargar el remoto.
- El regreso a Inicio desde un MF refresca el catálogo. Un `401` de catálogo limpia el perfil y el árbol y vuelve a `/ingresar`. El cierre explícito limpia la misma información local tras solicitar la salida a Kong. Las consultas usan el indicador global.

En un entorno publicado, el gateway debe dirigir `<apiBaseUrl>/shell/*` a `/api/shell/*` en el BFF y entregar un token válido para `servicios-datos`. Prueba una identidad con `CNT_SES.R` y acceso a la aplicación, y otra con sesión válida pero sin ese acceso.

[acceso-aplicaciones.spec.ts](../e2e/acceso-aplicaciones.spec.ts) comprueba la ausencia y la pérdida de sesión, la respuesta `401` al consultar el catálogo y el acceso por URL con el árbol ya cargado. Para validar identidad y sesión reales, sigue el [recorrido en el entorno publicado](validacion-portal.md#entorno-publicado).

## Cierre de sesión desde el Shell

El MF Login configura el ingreso. El cierre pertenece al Shell y queda disponible con una sesión confirmada aunque el perfil carezca de nombre.

`CierreSesionService` envía un formulario `POST` a `/datos/auth/salir` en el mismo host mediante `NAVEGACION_EXTERNA`. El enrutamiento del portal entrega esa ruta a Kong. El layout conserva la presentación de errores.

El flujo esperado finaliza la sesión del portal y regresa a `/ingresar`. El proveedor de Microsoft puede conservar su sesión. Los ensayos de navegador interceptan el `POST` en el mismo host. Confirma por separado la revocación de sesión y los destinos de redirección cuando estén configurados Kong y Keycloak.

```mermaid
sequenceDiagram
  autonumber
  participant N as Navegador
  participant S as Shell
  participant K as Kong
  participant KC as Keycloak
  N->>S: clic en Cerrar sesión
  S->>K: POST /datos/auth/salir (formulario, mismo host)
  S->>S: limpia perfil y catálogo en memoria
  K->>K: borra la sesión en Redis y revoca los tokens
  K-->>N: 302 a la salida de Keycloak (initiating_idp=samlentraid)
  N->>KC: logout
  KC-->>N: 302 /ingresar
```

## Estados de contenido y fallo de arranque

El anfitrión marca `aria-busy` durante la carga del Login y mantiene el área inactiva hasta que el montaje esté listo. Si el remoto falla o no está disponible, muestra «No pudimos abrir el ingreso» y ofrece reintentar. La falta de sesión y el fallo de la consulta de sesión siguen recorridos diferentes en el área privada.

La apariencia compartida vive en src/styles/estado-contenido.css, con clases prefijadas conecta-estado. El componente Angular y la contingencia estática de src/index.html comparten esos estilos. Si rechaza la inicialización de federación o el bootstrap, main.ts muestra la contingencia con Recargar y foco, sin importar un componente Angular antes de preparar la federación. Los fallos de descarga anteriores a la ejecución de main.ts no quedan cubiertos por ese catch.
