# Arquitectura del Shell

El Shell posee el marco visual, el catálogo y el ciclo de vida de la aplicación seleccionada. Cada MF conserva su contenido y su lógica de negocio, y recibe las capacidades del portal a través de la API pública de `@inter/mf-contrato`.

## Rol en la arquitectura de DATOS

En [desarrollo](inicio-datos.md), `npm start` conecta el Shell (`4210`) al BFF (`7300`). El Login (`4312`) solo se necesita para visualizar el ingreso. Con `npm run start:mf -- 4313` el Shell monta Administración con un perfil y un menú simulados. El MF conserva sus propias llamadas al MS de Administración (`7298`).

Los diagramas siguientes describen el flujo **previsto para un entorno publicado**. El diseño concentra los recursos y las API en el host del Shell, con redirecciones de ingreso al proveedor de identidad. Kong mantiene la sesión y entrega una cookie `__Host-datos`. Los dominios, la duración de la sesión, el canje de tokens y las políticas de red dependen de la configuración externa de DATOS. El Shell no lee ni almacena los tokens.

```mermaid
flowchart LR
  N[Navegador<br/>cookie __Host-datos] --> CF[CloudFront del Shell<br/>WAF por IP]
  CF -->|/| S3[(S3: Shell)]
  CF -->|/mf/&lt;id&gt;/*<br/>X-Conecta-Shell-Origen| MF[CloudFront de cada MF]
  CF -->|/datos/auth/*, /datos/api/*, /&lt;sitio&gt;/api/*<br/>x-conecta-entrada: shell| K[Kong<br/>openid-connect + conecta-token-exchange]
  K <-->|login y canje| KC[Keycloak<br/>realm Interrapidisimo]
  KC <-->|SAML| E[Entra ID<br/>GP_CNT_*]
  K -->|Bearer aud servicios-datos| BFF[BFF del Shell de DATOS]
  BFF -->|Token técnico| L[Lambda de integración con Keycloak]
  BFF -->|ObtenerMenuCompleto| ADM[MS de Administración]
  K -->|Operaciones de Administración| ADM
  K -->|Bearer aud servicios-&lt;sitio&gt;| API[API de cada sitio]
```

| Pieza                    | Responsabilidad                                                                            | Dónde vive                                                               |
| ------------------------ | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| Shell (este repositorio) | Ingreso público, guard de sesión, menú, carga y ciclo de vida de los MF, salida por `POST` | `Angular_Conecta_Portal_Datos_Shell`                                     |
| MF Login                 | Pantalla de ingreso; navega a `/datos/auth/login`                                          | `Angular_Conecta_Portal_Datos_Login_MF`                                  |
| MF Administración        | Edición del árbol de catálogos y de sus aplicaciones                                       | `Angular_Conecta_Portal_Datos_Administracion_MF`                         |
| CloudFront               | Orígenes de los MF, enrutamiento y política de contenido                                   | Referencia externa en `Terraform_Conecta_Gobierno_Datos`, `stacks/shell` |
| Kong y Keycloak          | Ingreso, canje y finalización de sesión                                                    | Configuración externa por validar                                        |
| BFF del Shell            | Perfil de sesión y menú filtrado por los permisos del usuario                              | `DOTNET_Conecta_Portal_Datos_Shell_BFF`                                  |
| MS de Administración     | Consulta del árbol completo y edición de catálogos y aplicaciones                          | `DOTNET_Conecta_Portal_Datos_Administracion_MS`                          |

### Ingreso

```mermaid
sequenceDiagram
  autonumber
  participant N as Navegador
  participant S as Shell (CloudFront)
  participant K as Kong
  participant KC as Keycloak
  participant E as Entra ID
  N->>S: GET {apiBaseUrl}/shell/ObtenerSesionActual
  S->>K: (x-conecta-entrada: shell)
  K-->>N: 401 → el Shell lleva a /ingresar
  N->>S: GET /datos/auth/login
  S->>K: ruta inter-login-conecta-portal-datos-shell
  K-->>N: 302 a Keycloak (PKCE, kc_idp_hint=samlentraid, scope openid aud-account-datos-canje)
  N->>KC: autorización
  KC->>E: SAML (MFA)
  E-->>KC: aserción con grupos (GUID)
  KC-->>N: 302 a /datos/auth/login?code=…
  N->>K: code
  K->>KC: canje del código (cliente-datos-web)
  K-->>N: Set-Cookie __Host-datos y 302 /inicio
```

### Llamada a una API (canje por sitio)

El BFF valida el token para `servicios-datos` y requiere `CNT_SES.R` para consultar la sesión o el menú. Para obtener el árbol completo usa una credencial técnica con permiso de lectura en Administración. El BFF filtra las aplicaciones activas por el `rolAcceso` del usuario y conserva sus antecesores activos. Cada servicio valida los permisos de sus operaciones. En Administración se requiere `CNT_ADM.R` o `CNT_ADM.A` para consultar y `CNT_ADM.A` para escribir.

El BFF reutiliza el token técnico mientras sea válido en esa instancia. El navegador recibe únicamente el menú autorizado.

```mermaid
sequenceDiagram
  participant S as Shell
  participant K as Kong
  participant B as BFF del Shell
  participant L as Lambda de Keycloak
  participant A as MS de Administración
  S->>K: GET {apiBaseUrl}/shell/ObtenerMenuAutorizado con cookie
  K->>B: GET /api/shell/ObtenerMenuAutorizado con Bearer
  B->>B: Validar token del usuario y CNT_SES.R
  opt Sin token técnico vigente
    B->>L: GET /token/{client_id}
    L-->>B: Token técnico
  end
  B->>A: GET /api/administracion/ObtenerMenuCompleto con token técnico
  A-->>B: Árbol completo
  B->>B: Filtrar por estado y permisos del usuario
  B-->>K: datos.gobiernos
  K-->>S: Menú autorizado
```

### Salida

`CierreSesionService` envía un formulario `POST` a `/datos/auth/salir` en el mismo host y limpia el estado local. En el entorno publicado se debe comprobar también la invalidación de la sesión en Kong y el retorno de Keycloak a `/ingresar`. La prueba del formulario en Playwright solo comprueba la parte del navegador. El perfil `mf-local` reinicia la sesión de prueba en `/inicio` sin contactar a Kong.

## Límites y estructura

```text
src/app/
├── core/
│   ├── autenticacion/       # config, guards, servicios, modelos y navegación externa
│   ├── config/              # conexión del Shell
│   ├── interceptors/        # respuestas de sesión y menú del perfil local
│   ├── mock/                # proveedores exclusivos de mf-local
│   ├── microfrontends/
│   │   ├── models/
│   │   ├── catalogo/       # services, models, enums, config
│   │   ├── federacion/     # services, models, tokens, validators
│   │   └── ciclo-de-vida/  # services, models, enums
│   ├── navegacion/         # services, validators y rutas compartidas
│   ├── menu/               # services, models, validators
│   ├── modales/            # services, models
│   ├── carga/              # services, models
│   ├── tema/               # services, constants
│   └── notificaciones/     # services, models
├── layout/
│   ├── shell-layout/
│   └── components/
│       ├── sidebar/
│       │   ├── models/panel-sidebar.model.ts
│       │   └── utils/        # proyección de rama y selección por URL
│       ├── barra-superior/
│       └── ruta-no-encontrada/
│           ├── ruta-no-encontrada.component.css
│           ├── ruta-no-encontrada.component.html
│           └── ruta-no-encontrada.component.ts
├── shared/
│   ├── assets/
│   ├── utils/
│   ├── components/
│   │   ├── modal/
│   │   ├── indicador-carga/
│   │   ├── estado-contenido/
│   │   │   ├── constants/estado-contenido.constants.ts
│   │   │   └── enums/
│   │   │       ├── estado-contenido.enum.ts
│   │   │       └── variante-accion-estado-contenido.enum.ts
│   │   └── notificaciones/
│   ├── constants/iconos.constants.ts
│   └── directives/
│       ├── foco-dialogo/
│       └── scrollbar-auto-hide/  # directiva, constants y specs
└── features/
    ├── acceso/             # constants y única page anfitriona del Login
    ├── inicio/
    │   ├── components/{bienvenida-inicio,tarjeta-inicio}/
    │   ├── models/aplicaciones-inicio.model.ts
    │   └── pages/inicio-page/  # componente con specs
    └── microfrontend/
```

Los componentes agrupan su TS, HTML y, cuando necesitan estilos propios, CSS en su propia carpeta. Los auxiliares se crean donde tienen consumidores reales: por ejemplo, el modelo de perfil pertenece a `barra-superior/models`, el enum de estado visual a `estado-contenido/enums` y la definición de un MF al padre `microfrontends/models`, compartido por catálogo, federación y ciclo de vida.

| Área                     | Decisiones que le pertenecen                                                                                                   |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| `core`                   | Disponibilidad, validación, navegación y coordinación de servicios y recursos. Los servicios de aplicación se proveen en raíz. |
| `layout`                 | Ubicación de regiones, composición de componentes, menú móvil y enlace entre eventos de UI y servicios.                        |
| `shared`                 | Presentación reutilizable con inputs y outputs; accesibilidad y comportamiento visual local.                                   |
| `features/acceso`        | Alojamiento público del MF Login fuera del layout del portal, con carga y recuperación.                                        |
| `features/inicio`        | Portada de Datos, búsqueda y navegación por los gobiernos, frentes y aplicaciones de la sesión.                                |
| `features/microfrontend` | Contenedor de montaje, sincronización de URL/tema y acciones de recuperación.                                                  |

Inicio y el adaptador de rutas desconocidas reutilizan `estado-contenido` para las vistas de error, vacío, sin accesos o sin resultados. El indicador de carga global cubre la espera. Las rutas internas de un MF se entregan a ese MF.

## Arranque y federación

`main.ts` llama a `initFederation({})` antes de importar `bootstrap.ts`. `iniciarAplicacion` recibe esa instancia del runtime y la registra mediante el token tipado `FEDERACION`. El cargador remoto utiliza esa misma instancia por inyección de dependencias.

`federation.config.mjs` configura las dependencias compartidas y la compatibilidad de versiones. El Shell no necesita otro manifiesto que duplique los destinos del catálogo: al seleccionar un MF, el cargador llama a `initRemoteEntry(url)`, busca en `remoteInfoRepo` el nombre registrado para el directorio de esa URL y luego llama a `loadRemoteModule(nombre, './montar')` sobre el runtime que devuelve la inicialización. Valida que el módulo exporte `montar` antes de entregarlo al orquestador.

El paquete del contrato no se comparte por import map: sus enums y su esquema se empaquetan en el consumidor. Esta configuración evita externalizar el subpath JSON del esquema como si fuera un módulo remoto y conserva una única fuente del esquema en el paquete del contrato.

La descarga es diferida. Inicio y el menú propio se construyen con el catálogo de la API, sin descargar todos los MF. El cargador comparte la promesa de un módulo por `id` y URL, y elimina una carga fallida de su caché para permitir reintentar. Se conserva el módulo importado; cada activación crea un montaje nuevo.

## Catálogo y menú

`CatalogoMfService` usa `ENDPOINTS_CATALOGO.obtenerMenuAutorizado`, que apunta a `<apiBaseUrl>/shell/ObtenerMenuAutorizado`. El Shell consume el contrato tipado del BFF y conserva el orden de `datos.gobiernos`. Un `401` limpia el catálogo y la sesión y lleva a `/ingresar`. La simulación con un solo remoto pertenece al perfil `mf-local` y nunca sustituye un error del servicio. Las pruebas E2E usan datos ficticios independientes de los ambientes.

`cargar()` reutiliza un catálogo válido; `refrescar()` fuerza una consulta y comparte la petición si ya existe una en curso. Mientras se consulta se conserva el árbol anterior. Un fallo vacía sus definiciones y presenta un estado recuperable con reintento. `limpiar()` cancela la consulta HTTP en curso y vacía los datos al cerrar sesión. Si la respuesta ya había llegado, sólo la consulta que sigue vigente puede aplicar su resultado.

El layout inicia la carga después de verificar la sesión y refresca al volver de un MF a Inicio. El guard de aplicaciones espera la consulta en curso o reutiliza el árbol en memoria. Una URL directa sin datos inicia la consulta. Los identificadores ausentes o inactivos llevan a «Aplicación no disponible». Ante un fallo del catálogo, el usuario puede reintentar desde el estado de error. Si falla la descarga de un MF autorizado, el reintento usa el catálogo vigente.

El contrato del backend entrega `activo` en cada nodo. El servicio recorre el catálogo una vez para calcular la disponibilidad heredada y producir el árbol visible y el índice de aplicaciones. Inicio y el menú lateral usan el mismo árbol, que omite nodos inactivos y grupos vacíos. El índice conserva los MF deshabilitados para distinguirlos de un código inexistente al entrar por URL directa.

Los identificadores corresponden a los códigos públicos de la API. El backend garantiza su unicidad y valida las URLs de entrada. El Shell resuelve las URLs relativas de `remoteEntry.json` contra la base del documento y construye las rutas por código. El router, Inicio y el menú lateral comparten los prefijos `/catalogo` y `/aplicaciones`.

El menú tiene dos fuentes con validadores propios:

- El árbol del Shell procede del BFF y define agrupaciones y aplicaciones disponibles.
- El módulo activo puede exportar `menu`, conforme al esquema público del contrato. Sus enlaces y grupos se incorporan debajo de su entrada mientras la activación siga vigente.

En el contrato 1.1.0, los enlaces pueden declarar [opciones contextuales](integracion-mf.md#menú-con-rutas-parametrizadas). El layout entrega la URL confirmada a `MenuShellService`. Si la ruta coincide con un hijo, `resolverOpcionesContextuales` extrae los parámetros por segmento y calcula los destinos de sus hermanos dentro del prefijo del MF. El sidebar despliega los hijos bajo su padre y conserva las demás opciones del nivel. El enlace del padre abre el listado y la flecha controla la visibilidad local del acordeón. El ID se deriva de la URL en cada navegación, sin almacenamiento adicional ni llamadas del MF para gestionar el menú.

La contribución del MF se asocia al propietario de su activación. Retirar una activación anterior no puede borrar la contribución de la siguiente. No se modifica el árbol original ni se descargan otros MF para descubrir sus menús. `activo` pertenece al catálogo del Shell; no se agrega por cuenta propia al menú definido por el contrato.

## Inicio del portal

El Shell resuelve `/`, `/inicio`, `/aplicaciones`, `/catalogo` y `/catalogo/:catalogoId` con `InicioPageComponent`. El BFF filtra el catálogo por roles y `CatalogoMfService.arbol()` descarta aplicaciones inactivas, ramas deshabilitadas y grupos vacíos. La página proyecta únicamente ese árbol. Conserva el orden de los hijos, sus rutas y el total de aplicaciones activas de cada rama. Abrir o buscar en el catálogo no descarga microfrontends. El guard `accesoMfGuard` valida cada enlace a `/aplicaciones/:mfId`.

### Portada y búsqueda

`BienvenidaInicioComponent` muestra el mapa de Colombia en capas. Los puntos y trazos son ilustrativos y respetan la preferencia de movimiento reducido. Su botón indica cuántas aplicaciones puede usar la persona y abre `/aplicaciones`. La ruta `/catalogo` se conserva por compatibilidad. En ambas rutas, `InicioPageComponent` reúne todas las aplicaciones autorizadas por gobierno. Al refrescar el árbol se actualizan las cifras, las tarjetas y la búsqueda.

`InicioPageComponent` crea una tarjeta por cada catálogo de primer nivel de `datos.gobiernos`, en el orden entregado por el BFF. Hasta cuatro tarjetas acompañan la bienvenida y las demás siguen debajo. El mismo criterio de orden se aplica a los hijos de cada catálogo y al menú lateral.

`TarjetaInicioComponent` conserva el nombre y el icono del catálogo. Cuando solo hay una aplicación autorizada en su rama, la tarjeta abre esa aplicación directamente. Si hay varias, abre `/catalogo/:catalogoId` y muestra los hijos inmediatos. El enlace para volver apunta al catálogo padre o a Inicio si se trata del primer nivel.

La búsqueda usa los campos `etiqueta` y `descripcion` de la aplicación y los nombres de los catálogos de su ruta. La comparación ignora tildes y mayúsculas. Inicio y el listado completo buscan en todas las aplicaciones autorizadas. Dentro de un catálogo se busca solo entre sus descendientes. `Ctrl+K` o `Cmd+K` enfoca el campo, `Escape` lo limpia y `Enter` abre una coincidencia única.

### Navegación y estados

Las tarjetas de cada grupo corresponden a sus hijos inmediatos. El enlace superior regresa a Inicio para un acceso directo o al padre de la rama que se está explorando. Al cambiar de vista, el foco pasa al encabezado. Actualizar el mismo grupo conserva el foco y la consulta. La navegación del sidebar de CAOS sigue siendo independiente de las tarjetas.

Si el catálogo queda vacío se presenta `SinAccesos`. Si solo desaparece el grupo solicitado, se puede volver al inicio. Un error de consulta ofrece reintentar y un 401 devuelve al ingreso. Al regresar desde una aplicación se vuelve a consultar el catálogo de la sesión.

La composición hereda los temas y los controles de CAOS. Los márgenes, las superficies y las acciones usan los tokens del Shell. Las consultas de contenedor adaptan las tarjetas al espacio disponible, también al contraer el menú. Los mapas de cada tema están en `public/texturas`. Las tarjetas y el menú comparten la máscara de esquina de `src/app/shared/assets`.

## Rutas y ciclo de vida

Angular conserva el layout y utiliza `/aplicaciones/:mfId/**` para alojar el MF. La raíz muestra Inicio y `/catalogo/:catalogoId` resuelve gobiernos y frentes habilitados con la misma feature. Dentro del mismo MF, los cambios de ruta, consulta, fragmento o tema invocan `actualizar` sobre el montaje existente.

El servicio de navegación recibe destinos relativos al prefijo de la instancia. Rechaza URLs externas, rutas absolutas, escapes de directorio y construcciones que salgan de ese prefijo. Devuelve los estados del contrato según el resultado del router; una navegación sin cambios incluye su ruta final.

La ruta de negocio se resuelve antes del montaje. [accesoMfGuard](../src/app/core/microfrontends/catalogo/guards/acceso-mf.guard.ts) espera al catálogo cuando es necesario. Si el árbol está disponible y el identificador falta o está inactivo, redirige a `/aplicacion-no-disponible`. Si falla la carga del catálogo, la página permite reintentar sin descargar el remoto.

[MicrofrontendPageComponent](../src/app/features/microfrontend/pages/microfrontend-page/microfrontend-page.component.ts) entrega la definición resuelta al [orquestador](../src/app/core/microfrontends/ciclo-de-vida/services/orquestador-mf.service.ts). El Login reutiliza el orquestador con su definición pública, independiente del catálogo.

```mermaid
sequenceDiagram
  autonumber
  participant G as Guard de acceso
  participant C as CatalogoMfService
  participant P as Página anfitriona
  participant O as OrquestadorMfService
  participant L as CargadorRemotoService
  participant MF as Remoto
  G->>C: Esperar catálogo y comprobar acceso
  alt Aplicación ausente o inactiva
    G-->>G: Redirigir a la pantalla de indisponibilidad
  else Aplicación disponible
    P->>C: Obtener la definición por código
    P->>O: sincronizar con definición, ruta, contenedor y tema
    O->>O: Revocar la activación anterior
    O->>L: Cargar la definición
    L->>MF: Resolver manifiesto y módulo ./montar
    L-->>O: Módulo con función montar
    O->>O: Validar menú y anexar el nodo del montaje
    O->>MF: montar con contexto y servicios
    MF-->>O: Promesa resuelta con el montaje
    O->>MF: actualizar con el contexto más reciente
    O->>O: Habilitar capacidades y publicar el menú
    P->>O: Cambiar ruta o tema en el mismo MF
    O->>MF: actualizar
    P->>O: Cerrar el contenedor
    O->>MF: desmontar
  end
```

Si falla la descarga, la validación o el montaje, el estado pasa a `Error`, el portal muestra «No pudimos abrir [nombre]» con Reintentar y la descarga fallida sale de la caché para permitir otro intento.

`montar` debe devolver una promesa; `actualizar` debe terminar de forma síncrona y devolver `undefined`. Los contextos contienen identidad, prefijo, URL completa del portal y tema; el Shell entrega snapshots inmutables.

La revocación es inmediata e idempotente: deshabilita las capacidades, retira la contribución de menú, resuelve los modales pendientes del propietario y retira sus referencias visuales de carga. Después se intenta `desmontar` una sola vez. Un montaje que termine tarde se limpia sin incorporarse al portal. Un error de desmontaje queda registrado y no impide salir o abrir otra aplicación.

Los servicios entregados al MF cierran sobre su identidad y vigencia. Una instancia obsoleta no puede cambiar el tema, navegar o publicar sobre la siguiente; una nueva operación de carga se rechaza antes de ejecutar su callback. Las operaciones que ya estaban ejecutándose conservan sus promesas y siguen siendo responsabilidad del MF para su cancelación efectiva.

## Servicios globales y presentación

| Servicio       | Estado y reglas                                                                                                                                                                             |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Modales        | Cola FIFO con un modal visible. El resultado corresponde a su tipo. Al salir del propietario se resuelve como cancelado o cerrado. Un identificador evita respuestas de una vista obsoleta. |
| Carga          | Referencias concurrentes por propietario. Conserva el valor o error del callback, y evita ocultar cargas de otra activación.                                                                |
| Tema           | Tema observable y atributo `data-caos-theme` de `html`, con valores del contrato. El cambio actualiza el MF sin remontarlo.                                                                 |
| Notificaciones | Conserva el evento del contrato dentro de `{ clave, mfId, notificacion, leida }`. Deduplica por MF e ID estable del evento. Repetirlo conserva su estado leído.                             |

`ShellLayoutComponent` compone el sidebar, la barra superior y el outlet. Aloja el modal y proyecta la bandeja junto a la campana. `AppComponent` aloja el único indicador de carga fuera del outlet raíz para cubrir el ingreso público y las rutas privadas. El fondo queda inerte durante los diálogos de interacción o carga.

El modal compartido presenta una superficie con recorte cóncavo en la esquina superior derecha y un cierre circular de 44 px. La máscara CSS combina un fondo opaco y `modal-recorte.svg` mediante `mask-composite: exclude`. El SVG local define únicamente la geometría y se empaqueta como recurso del componente. Solo se enmascara `.superficie`, que es decorativa. Esa esquina no vuelve a aplicar un radio exterior, para evitar un filamento en la intersección. El diálogo no usa un filtro de sombra sobre el cierre y la superficie, que produciría un halo claro. El diálogo, su foco y el cierre permanecen fuera de esa máscara. La cabecera con el icono permanece visible, con una separación CAOS `2xl` de 16 px hasta el título. `.contenido` desplaza título, mensaje y acciones cuando exceden el alto disponible. El scroll comienza debajo del recorte.

El modal hereda Próspero y resuelve superficie, botones y colores semánticos con CAOS. Usa los tokens `icon-semantic-*-firts` para sus indicadores y una capa negra translúcida derivada de `--caos-background-degrade-scan-100` para oscurecer el portal. Su ancho máximo es 464 px y su altura se adapta al contenido, limitada por el viewport. Los indicadores miden 40 px. Las acciones siguen al mensaje con la separación CAOS `2xl`. `ICONOS_TIPO_MODAL`, en sus constantes locales, selecciona Lucide para éxito, información, error y confirmación. La confirmación combina el contorno `Hexagon` y los dos trazos interiores del icono de advertencia de Lucide. El diálogo utiliza el título y el mensaje visibles como nombre y descripción. Se conservan el texto plano, las etiquetas, las respuestas, la cola y las reglas de foco, Escape y restauración del control de origen.

El indicador global presenta un spinner en un diálogo centrado, contiene el foco y lo restaura al terminar. La consulta del catálogo, la descarga y el montaje de remotos y las operaciones delegadas a `carga.ejecutar` registran su actividad en el mismo servicio. Un modal de interacción tiene prioridad y oculta el spinner mientras pide una respuesta. Al cerrar ese diálogo, el indicador reaparece si queda trabajo pendiente. La bandeja de notificaciones cede ante ambos diálogos.

En escritorio, el layout reserva 264 px para la barra lateral expandida y 76 px para la compacta. El panel mide 252 o 64 px y queda a 12 px del borde exterior. La marca y el acceso a Inicio permanecen arriba. El botón superior contrae el menú y en móvil permite cerrarlo. El selector de tema queda en el extremo derecho del pie. En la barra compacta, el botón para expandir se sitúa sobre el selector y ambos quedan centrados.

La raíz muestra los gobiernos. Entrar a un gobierno, frente o subcatálogo sustituye la lista por sus hijos inmediatos. Una flecha y el nombre del destino permiten volver al nivel anterior, tanto en la barra expandida como en el panel flotante. La selección combina fondo y franja violeta. Un punto identifica la rama de la pantalla activa. Los subítems de los MF se despliegan bajo su grupo con sangría y separadores horizontales.

El Shell conserva el tema (`conecta.portalDatos.tema`) y el estado del menú de escritorio (`conecta.portalDatos.sidebarColapsado`) en `localStorage`. Si el navegador bloquea el almacenamiento, los cambios se mantienen en memoria. La apertura del menú móvil es independiente de la preferencia de escritorio.

Explorar o volver entre agrupaciones conserva la URL, el historial y la instancia del MF. `MenuShellService` identifica cada aplicación con `mfId`. El sidebar selecciona la ruta más específica y solo abre un nivel cuando contiene destinos que se pueden explorar. Si el menú está vacío o su único enlace repite la raíz del MF sin hijos visibles, el acceso del catálogo queda seleccionado junto a las aplicaciones del mismo nivel. Un enlace único a una ruta distinta sí abre su nivel. Al retroceder, cada catálogo que contiene la pantalla activa mantiene el fondo, la franja violeta y el punto.

Dentro del MF, los grupos se despliegan debajo de su nombre y pueden quedar abiertos a la vez. Un enlace directo abre los grupos que contienen la página activa. El botón «Volver» lleva al catálogo que contiene la aplicación. En un enlace con opciones contextuales, el nombre lleva al listado y la flecha pliega o despliega los subítems. Al pasar el puntero sobre el nombre o la flecha se resalta la fila completa.

En el árbol, `hijos: undefined` indica que el montaje aún no ha publicado su menú y `hijos: []` indica que se aceptó un menú vacío. Mientras se carga el MF o si falla el montaje, se conserva la selección anterior del catálogo. Al completar el montaje, el sidebar recupera el nivel correspondiente a la URL. Las rutas de Inicio y catálogo, el tema y las actualizaciones del mismo catálogo respetan la exploración manual.

Al salir de un MF, el sidebar conserva la rama explorada o vuelve al catálogo padre si todavía mostraba el menú interno. Volver a elegir el MF activo conserva la página, la consulta y el fragmento. El Shell solo presenta los enlaces del contrato y del catálogo. Inicio en el sidebar restablece ambos recorridos.

En escritorio, el panel flotante conserva el ancho de la barra compacta y la posición de `main`. Tab recorre los controles sin abrirlo. El puntero permite previsualizarlo y se entra con clic, Enter o flecha derecha. El panel utiliza la misma plantilla `rama` y conserva el botón Volver al desplazar las opciones. Permanece abierto mientras el puntero o el foco están dentro y permite cambiar de nivel. Escape cierra el panel y devuelve el foco al disparador. También se cierra al salir de la región, pulsar fuera, elegir un destino, desplazar la ventana, cambiar su tamaño o suspender la interacción por navegación, carga o error.

`SidebarComponent.interaccionSuspendida` cede ante modales y carga global. `colapsoSolicitado` cambia únicamente el ancho. Abrir un nivel no lo amplía. `PanelSidebar`, en `sidebar/models`, conserva origen, posición e intención de foco, sin duplicar el contexto explorado. Las utilidades locales resuelven recorridos y claves vigentes. `core` sigue siendo propietario de la composición. Volver restaura el foco y el scroll del nivel anterior. Los enlaces son `RouterLink` reales y respetan los modificadores nativos. En móvil, los grupos mantienen abierta la navegación y los destinos la cierran. Tab queda contenido mientras el fondo está inerte y Escape vuelve al control de apertura.

La barra superior utiliza el token global `--conecta-topbar-height`, de 52 px. Los controles de la campana y el perfil comparten la altura de 32 px del token `--conecta-topbar-control-size`. En móvil miden 44 px y se oculta el primer nombre. Las iniciales derivan del nombre recibido en `PerfilSesion`. Si falta el nombre se muestra «Mi cuenta».

La barra usa el perfil obtenido por `GET <apiBaseUrl>/shell/ObtenerSesionActual`. Al cerrar la sesión se limpian el perfil y el catálogo. El layout presenta el error si el navegador rechaza la navegación.

Los dos desplegables se alinean con el extremo derecho del grupo de controles. El panel de perfil centra el avatar, el nombre completo, el correo y el botón para cerrar sesión. Su ancho máximo es de 288 px y el de la bandeja es de 320 px. En móvil ambos respetan los márgenes de la ventana y admiten desplazamiento interno.

La campana abre una bandeja con `role="region"` y nombre accesible. La campana y la cabecera de la bandeja muestran el mismo contador de eventos sin leer de `NotificacionesShellService`. Cada entrada distingue su nivel mediante un icono de Lucide y muestra título y mensaje. Un punto de acento indica que sigue sin leerse. La lista se desplaza dentro del panel y admite mensajes largos. Se cierra al alternar la campana, pulsar fuera o usar Escape. En este último caso el foco vuelve a la campana. El documento sigue disponible para interactuar y desplazarse. Si aparece un modal o una carga global, la bandeja se oculta y conserva el estado del servicio.

Perfil y notificaciones se excluyen tanto con puntero como con teclado. Abrir la navegación móvil o elegir un destino cierra los desplegables. Los registros y sus marcas de lectura permanecen en el servicio. Esto evita que un panel reaparezca detrás al cerrar el menú móvil. El perfil cierra por navegación sin devolver el foco al control de la vista abandonada.

Después de una navegación o un diálogo global, el layout recupera el foco en `main` únicamente si quedó en el documento al retirarse el origen. Conserva cualquier foco válido restaurado o asignado por el MF. Leer una notificación sin destino o cuyo destino no cambia la URL devuelve el foco a la campana, siempre que otra interacción o un diálogo no lo haya tomado.

`BarraSuperiorComponent` dispone del slot de proyección `ng-content select="app-bandeja-notificaciones"` dentro del contenedor de la campana. El layout crea la bandeja, conecta sus inputs y outputs con el servicio, y la proyecta en ese slot. La barra conserva la posición visual del desplegable y no adquiere el estado global de sus registros.

La campana está activa para el flujo del contrato. Este host entrega `servicios.notificaciones` al MF, con `publicar` y `abrir` vinculados a la activación vigente. El receptor valida los eventos, fija su origen, deduplica y actualiza la bandeja en memoria. No mantiene una señal de disponibilidad constante ni depende de una conexión persistente. La capacidad sigue siendo opcional en el contrato para otros hosts.

Los registros y su marca de lectura permanecen en memoria durante la página y sobreviven al desmontaje del MF que los publicó. El modelo del servicio se entrega a la UI por composición tipada, sin un mapper que duplique `NotificacionShell`. El canal global, la persistencia, la reconexión y la lectura sincronizada con el backend quedan pendientes.

## Estados de contenido

[EstadoContenidoComponent](../src/app/shared/components/estado-contenido/estado-contenido.component.ts) distingue `Vacio`, `SinAccesos`, `Error`, `PrimerUso` y `SinResultados`. Sus constantes definen textos e iconos predeterminados. Los anfitriones señalan la carga con `aria-busy` y el indicador global gestiona la espera. Cuando hay un error, el título y la descripción indican qué pasó y qué se puede hacer.

`titulo` y `descripcion` personalizan el contenido. El componente admite una ilustración proyectada mediante `[ilustracionEstado]`. Si `etiquetaAccion` tiene texto, muestra un botón que emite `accionSolicitada`. El valor de `varianteAccion` puede ser `Primaria` o `Contorno`. El contenedor también puede proyectar una acción secundaria mediante `[accion-secundaria]`.

`compacto=false` conserva la composición general. La bandeja utiliza `compacto=true` y `mostrarTitulo=false`; este último input oculta el título visual pero mantiene el nombre accesible del estado. Su valor predeterminado es `true`. Los tipos y variantes viven en `estado-contenido/enums`, sin agregar modelos globales para decisiones locales.

El estado normal se estira a toda el área que suministra su contenedor y centra la composición en ambos ejes. `main`, la feature, el anfitrión y el nodo `.mf-montaje` encadenan su distribución con grid para mantener esa altura disponible, también dentro del MF y en una ruta desconocida. Solo el texto tiene un máximo de 36 rem; el estado no reduce el área a una caja de altura fija. El CSS de `ruta-no-encontrada` mantiene ese mismo enlace de distribución. El modo compacto del desplegable conserva su altura natural.

## Iconos centralizados

El Shell y Administración usan `@inter/iconos-conecta@1.0.0` con `@lucide/angular@1.89.0`. Los controles estáticos se agrupan en `ICONOS_SHELL`. El icono del menú, las tarjetas y las coincidencias de búsqueda se resuelve mediante `resolverIcono` con la clave recibida en el catálogo.

Native Federation incluye ambos paquetes en `skip`. Cada aplicación empaqueta los iconos que necesita y carga el resto por grupos. El índice de nombres se consulta al abrir el selector de Administración.

Las claves históricas como `chart` se resuelven mediante los alias del paquete. Una clave desconocida muestra un archivo. Los nombres del catálogo nunca se convierten en direcciones de descarga.

## Arranque y optimización local

`esbuild.configurations.development.optimization` es `true`. `sourceMap` conserva los mapas de CSS y desactiva los de JavaScript. El servidor Vite incrusta los mapas en las respuestas de módulos y puede reconstruir su contenido original incluso con `sourcesContent: false`; en este proyecto volvía a incluir el módulo completo de Lucide. La depuración de TypeScript con mapas en el navegador requiere habilitar temporalmente `sourceMap.scripts` y reiniciar el servidor.

`serve-original.options.prebundle` es `false`, coherente con el builder de Angular, que desactiva el preempaquetado cuando hay optimización de scripts. El servidor puede emitir advertencias de análisis sobre los imports dinámicos del runtime de federación y `es-module-shims`; son imports resueltos durante la ejecución y se comprueban con el MF de prueba.

La primera visita descarga el código del Shell, Inicio, Angular y las dependencias compartidas, además de CSS, fuentes, marca y configuración. `initFederation({})` prepara el mapa usando el `remoteEntry.json` del propio Shell. El catálogo contiene metadatos y URLs; `CargadorRemotoService` solicita el manifiesto y el módulo de un MF al abrir esa aplicación. El HTML inicial conserva `app-root` vacío y el layout se representa una sola vez desde Angular.

Al medir la carga inicial, distingue la sesión simulada de la real y registra navegador, caché, perfil de compilación y tamaño del catálogo. Con sesión activa, verifica que explorar Inicio no descarga las aplicaciones de negocio. Sin sesión, `/ingresar` sí necesita el manifiesto del Login.

## Estilos compartidos

`angular.json` registra una sola vez las hojas globales, en este orden:

1. `src/styles/tokens/caos.tokens.css`: tokens CAOS originales.
2. `src/styles/tipografia.css`: declaraciones originales de Prospero.
3. `src/styles/tokens/conecta.tokens.css`: roles semánticos del portal y valores compartidos de movimiento y capas.
4. `src/styles.css`: base de documento, herencia de controles y foco visible.
5. `src/styles/acciones.css`: estados de acciones y regresos compartidos.
6. `src/styles/scrollbar.css`: apariencia global de las barras nativas en ambos ejes.

Las fuentes permanecen en `public/fonts/prospero`: regular, semibold y bold con sus variantes itálicas. Los archivos originales de tokens, tipografía y fuentes se preservan. `conecta.tokens.css` referencia las variables CAOS y conserva su resolución por tema y viewport; no copia sus valores. El documento utiliza `data-caos-theme` y `data-caos-viewport="auto"`.

`conecta-accion` comparte los estados normal, hover, foco, presión e inactivo entre los controles que los necesitan. La variante secundaria de las cards conserva fondo transparente y utiliza acento suave al interactuar; la variante de contorno del modal utiliza pares de texto y fondo CAOS con contraste comprobado en ambos temas. `conecta-disparador` transmite el estado del enlace de una card a su indicador de acción, sin anidar botones. `conecta-retorno` conserva fondo transparente y subraya únicamente el texto al interactuar. Cada componente mantiene su composición y el foco visible de la base global.

`ScrollbarAutoHideDirective` se activa una sola vez mediante `hostDirectives` en `AppComponent`. Delega scroll, rueda, puntero y foco en el documento; los MF montados después no necesitan registrar otra instancia ni importar la hoja global. Solo resuelve los ancestros del evento y agrupa el movimiento del puntero por frame, fuera de Angular. Cada zona desplazable tiene un plazo de 1500 ms desde su última actividad; la pulsación y el foco utilizado con teclado la mantienen visible. El documento se normaliza a `scrollingElement` y se respeta su bloqueo durante un modal.

La directiva alterna marcadores `data-conecta-scrollbar-visible`, sin modificar overflow, dimensiones, foco ni posiciones. `scrollbar.css` mantiene el espacio de la barra y oculta únicamente sus colores; los roles `--conecta-scrollbar-*` referencian CAOS. Usa propiedades estándar y, en Chromium/WebKit, pseudoelementos para el acabado redondeado, restaurando las propiedades estándar a `auto` para evitar conflictos. El contraste forzado conserva el aspecto nativo del sistema. Al destruirse se retiran listeners, frames, temporizadores y atributos; los temporizadores también descartan zonas desmontadas sin `focusout`. Los iframe y Shadow DOM requieren integración dentro de su propio ámbito.

Los specs verifican el plazo exacto, su reinicio, zonas anidadas, ambos ejes, teclado, pulsación, bloqueo del documento y limpieza. `e2e/scrollbar.spec.ts` verifica un área agregada dentro del MF después del montaje, ocultación sin cambios de tamaño, reactivación, arrastre real de la barra, scroll del viewport, ambos temas e interacción táctil en móvil. La configuración de Playwright retira `--hide-scrollbars` de Chromium headless para que la validación y las capturas incluyan las barras reales.

Los roles DATOS distinguen las superficies que aparecen en las referencias visuales sin fijar colores por componente:

| Rol                               | Base o comportamiento                                                                   |
| --------------------------------- | --------------------------------------------------------------------------------------- |
| `--conecta-surface-canvas`        | Superficie general CAOS; fondo del contenido.                                           |
| `--conecta-surface-sidebar`       | Canvas CAOS; fondo lateral.                                                             |
| `--conecta-surface-floating`      | Canvas CAOS; desplegables y paneles flotantes.                                          |
| `--conecta-surface-menu-selected` | Selección neutra CAOS; página activa, acompañada del acento violeta.                    |
| `--conecta-border-subtle`         | Borde CAOS sobre canvas; separadores discretos.                                         |
| `--conecta-brand-filter`          | Adaptación de la marca SVG existente: oscuro en tema claro y sin filtro en tema oscuro. |

Estos roles conservan la resolución de los temas claro y oscuro. La superficie móvil utiliza también el rol de superficie general. Los tokens CAOS originales, las declaraciones tipográficas y los archivos de fuentes no se modifican para aplicar este diseño.

Todos los estilos se escriben en CSS nativo: las hojas globales y los estilos de componentes tienen extensión `.css`, y la configuración de generación de Angular conserva esa convención. No se utiliza preprocesamiento de estilos. Los componentes consumen variables para colores, tamaños, espacios, bordes, radios y tipografía.

Las media queries estructurales declaran el umbral nativo de `768px`, alineado con la transición CAOS; CAOS mantiene además su umbral de escritorio en `1024px`. Las custom properties no se resuelven en la condición de una media query, por lo que esos umbrales se documentan como decisiones de adaptación del sistema. No hay un archivo auxiliar de breakpoints. Los MF montados en el documento heredan tokens y familia tipográfica; no deben registrar otra vez las hojas globales o los `@font-face`.

Para un MF ejecutado de forma independiente hace falta acordar la distribución y versión de esa base visual. Este repositorio no publica un paquete de estilos ni declara un servicio externo para hacerlo. El detalle de consumo está en [integración de MF](integracion-mf.md#estilos-en-el-mf).

## Documentación y validación

El Shell utiliza JSDoc en español junto a las declaraciones. La primera frase explica el propósito de la función. Cuando corresponde, la documentación describe los efectos sobre la sesión, la navegación o el foco, el tratamiento de operaciones simultáneas y la liberación de recursos.

Usa `@param` para aclarar el significado de las entradas, `@returns` para explicar resultados y casos especiales, y `@throws` para excepciones. En operaciones asíncronas, indica cuándo se rechaza la promesa. Evita repetir los tipos de TypeScript o narrar instrucciones línea por línea. Al cambiar un comportamiento, actualiza su documentación y las pruebas que lo verifican.

El formato automático usa un ancho objetivo de 140 caracteres para TypeScript y conserva 100 para HTML y CSS, según [`.prettierrc`](../.prettierrc). Las firmas, llamadas y expresiones permanecen en una línea cuando el formateador puede mantenerlas dentro de ese ancho; las construcciones más largas se distribuyen en varias líneas.

Los `*.spec.ts` se ubican junto a su implementación y prueban comportamientos: consumo HTTP del catálogo, validación del menú de los MF, concurrencia y reintentos, confinamiento de navegación, cola y resolución de modales, deduplicación, activaciones tardías y limpieza, accesibilidad y eventos de UI. Los dobles se sitúan en las fronteras de HTTP, router y runtime federado cuando el escenario lo requiere.

Playwright ejecuta el portal en el puerto 4410. Los escenarios de orquestación interceptan los catálogos, el `remoteEntry.json` y el ESM de un remoto de prueba; el runtime real carga esos recursos y el orquestador ejecuta el contrato. Se comprueban navegación interna, historial, URL profunda, tema, modal, desmontaje y menú, además de la navegación general y móvil. Un escenario adicional utiliza el catálogo entregado sin interceptarlo y genera capturas en oscuro, claro y móvil. Estas pruebas no validan un backend o un MF de negocio desplegado.

Los escenarios incluyen publicación y apertura desde el MF de prueba mediante `servicios.notificaciones`, sin sustituir la disponibilidad del servicio, y comprueban la ocupación completa del área de contenido. `e2e/sidebar-colapsado.spec.ts` protege la navegación lateral con puntero, teclado y árboles largos; `e2e/sidebar-rama.spec.ts` comprueba los niveles, el regreso, el menú exclusivo del contrato, los MF sin contribución y la conservación de página, historial e instancia. `e2e/inicio.spec.ts` cubre la jerarquía real, los recorridos independientes del aside y el contenido central, los accesos directos, las rutas, recargas, historial y ausencia de precarga de MF. También comprueba Próspero, ambos temas y ausencia de desbordamiento en 1440, 1024, 768, 390 y 320 px, con capturas para revisión visual.

`e2e/acciones.spec.ts` comprueba contraste efectivo de texto e iconos, estados hover y presión, foco visible, acciones deshabilitadas y regresos sin relleno, incluyendo modal y errores recuperables. `e2e/cuenta-notificaciones.spec.ts` cubre ambos paneles en claro, oscuro y móvil, deduplicación y lectura desde el contrato, exclusión con teclado, cierre por navegación y veinte notificaciones con textos extensos en un viewport pequeño. El estado de la validación global se consolida en la planeación al cerrar los comandos del proyecto.

`e2e/recuperacion-mf.spec.ts` provoca errores de descarga, menú y montaje con el runtime real. Verifica acceso alternativo desde el catálogo, recarga, reintento, historial y retirada de opciones anteriores; además comprueba que recuperar una descarga entra al menú aceptado con la misma URL. El contraste de los cuatro niveles de notificación se mide antes y durante el hover en ambos temas, incluyendo el fondo de sus iconos.

`e2e/sidebar-seleccion.spec.ts` recorre gobiernos, frentes y subfrentes: comprueba selección y punto sin expansión automática, limpieza al volver a Inicio, ausencia de marcas en otras ramas y cambio al menú de un MF. Repite las marcas en claro, oscuro, 1440/390/320 px y en el panel colapsado.

`e2e/modal.spec.ts` solicita las cuatro variantes desde el MF mediante el contrato real, comprueba las respuestas de cierre y el ciclo de Tab, y genera capturas en claro y oscuro a 1440 y 390 px. Una solicitud extensa verifica el desplazamiento interior, la estabilidad del cierre, los límites del viewport y los resultados de Escape y confirmación en una pantalla de 390 × 340 px. Las solicitudes adicionales pertenecen a la fixture y no se publican en los assets del portal.

TypeScript usa `noUncheckedIndexedAccess` y Angular verifica las plantillas en modo estricto. Ejecuta `npm run typecheck` y `npm run build:development` para comprobar una copia local. Los perfiles de entrega requieren las [variables de CI](ci-cd.md#grupos-de-variables-library).

El catálogo del BFF se consume mediante `RespuestaCatalogo`, sin validación por JSON Schema. El menú interno que exporta cada MF conserva su contrato independiente: `tools/generar-validadores.mjs` precompila exclusivamente `@inter/mf-contrato/menu.schema.json` en `src/app/core/menu/validators/generated/`. Ajv sólo se ejecuta en desarrollo; la CSP no necesita `'unsafe-eval'`. `npm run validadores:generar` regenera ese validador al cambiar el contrato y `npm run validadores:verificar`, incluido en lint, comprueba que esté actualizado.

El presupuesto de estilos por componente es de 8 kB de advertencia y 10 kB de error; tanto Inicio como el sidebar quedan por debajo del umbral de advertencia. Se agrupan reglas comunes y se heredan los estilos de la base global para evitar duplicarlos. El presupuesto inicial sigue en 500 kB de advertencia y 1 MB de error.

Consulta [Validación del portal](validacion-portal.md) para repetir las pruebas y distinguir el alcance de los escenarios simulados y el de las verificaciones de un entorno publicado.
