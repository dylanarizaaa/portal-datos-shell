# Angular_Conecta_Portal_Datos_Shell

[![Tecnología](https://img.shields.io/badge/Angular-22.2.7-blue)](package.json)
[![Arquitectura](https://img.shields.io/badge/Shell-Native%20Federation-green)](federation.config.mjs)
[![Plataforma](https://img.shields.io/badge/Plataforma-Web-orange)](angular.json)

## 📝 Descripción

El Shell de **Portal Datos** verifica la sesión, muestra el menú que autoriza el BFF de DATOS y aloja tanto el ingreso con Microsoft como las aplicaciones de cada equipo. Angular Router dirige la navegación y Native Federation monta cada microfrontend (MF) mediante `@inter/mf-contrato`. El portal comparte los componentes visuales de CAOS con CONECTA y mantiene su propia identidad y catálogo.

Para probar el montaje con dos repositorios basta con [iniciar el MF y el Shell por puerto](#prueba-de-un-mf-por-puerto). La [guía de arranque](docs/inicio-datos.md) explica también cómo comprobar los permisos con el BFF y el MS de Administración.

## 🏗️ Arquitectura del sistema

### 🔷 Flujo de sesión y carga de aplicaciones

```mermaid
sequenceDiagram
    actor Persona
    participant Shell
    participant API as BFF de DATOS
    participant MS as MS de Administración
    participant Login
    participant Kong
    participant MF as Aplicación
    Persona->>Shell: Entrar a /inicio
    Shell->>API: GET /api/shell/ObtenerSesionActual
    alt Sesión activa
        API-->>Shell: 200 con perfil
        Shell->>API: GET /api/shell/ObtenerMenuAutorizado
        API->>MS: ObtenerMenuCompleto con credencial técnica
        MS-->>API: Jerarquía de catálogos y aplicaciones
        API->>API: Filtrar por estado y roles del usuario
        API-->>Shell: Gobiernos y aplicaciones autorizados
        Shell-->>Persona: Inicio y menú lateral en el orden del BFF
        Persona->>Shell: Elegir aplicación
        Shell->>MF: Cargar manifiesto y módulo
        MF-->>Shell: Montaje y menú opcional
        Shell->>MF: Actualizar contexto
    else Sin sesión
        API-->>Shell: 401
        Shell->>Login: Montar en /ingresar
        Persona->>Login: Iniciar sesión con Microsoft
        Login->>Kong: GET /datos/auth/login
        Kong-->>Shell: Regresar a /inicio tras el ingreso
    else Error al verificar
        Shell-->>Persona: Reintentar o ir al ingreso
    end
```

El diagrama muestra el flujo integrado con las rutas del BFF. En el dominio publicado se prevé que Kong coordine el ingreso con Keycloak y Entra ID. El navegador conserva la cookie `__Host-datos`. El BFF utiliza la identidad de DATOS para determinar los accesos y obtiene de la integración de Keycloak una credencial técnica para consultar Administración. Esa credencial permanece en el servidor. Cada API de negocio valida su propia autorización.

Los diagramas de ingreso, canje, salida y montaje se pueden consultar en [arquitectura](docs/arquitectura.md#rol-en-la-arquitectura-de-datos) e [integración del Login](docs/integracion-login.md).

### 📁 Estructura de directorios

<details>
<summary>Ver el árbol completo (245 archivos)</summary>

```text
.
├── .vscode/
│   ├── extensions.json
│   ├── launch.json
│   └── tasks.json
├── docs/
│   ├── vistas-datos/
│   │   ├── admin-editor.png
│   │   ├── admin-movil.png
│   │   ├── admin.png
│   │   ├── catalogo.png
│   │   ├── datos.png
│   │   ├── inicio-claro.png
│   │   ├── inicio-movil.png
│   │   ├── inicio-reducido.png
│   │   ├── inicio.png
│   │   ├── login-movil.png
│   │   ├── login.png
│   │   ├── menu-movil.png
│   │   └── productos.png
│   ├── arquitectura.md
│   ├── ci-cd.md
│   ├── despliegue.md
│   ├── gestion-de-procesos.md
│   ├── guia-embeber-portal.md
│   ├── inicio-datos.md
│   ├── integracion-login.md
│   ├── integracion-mf.md
│   └── validacion-portal.md
├── e2e/
│   ├── fixtures/
│   │   ├── catalogo-jerarquia.fixture.ts
│   │   ├── estilos.fixture.ts
│   │   ├── montar.mjs
│   │   ├── portal.fixture.ts
│   │   └── proyectos.mjs
│   ├── integracion-login/
│   │   └── login.spec.ts
│   ├── acceso-aplicaciones.spec.ts
│   ├── acciones.spec.ts
│   ├── arranque-cierre.spec.ts
│   ├── catalogo-api.spec.ts
│   ├── catalogo-jerarquia.spec.ts
│   ├── cuenta-notificaciones.spec.ts
│   ├── diseno-shell.spec.ts
│   ├── inicio.spec.ts
│   ├── menu-contextual.spec.ts
│   ├── modal.spec.ts
│   ├── navegacion.spec.ts
│   ├── orquestacion.spec.ts
│   ├── recuperacion-mf.spec.ts
│   ├── scrollbar.spec.ts
│   ├── sidebar-colapsado.spec.ts
│   ├── sidebar-rama.spec.ts
│   └── sidebar-seleccion.spec.ts
├── pipelines/
│   └── release/
│       ├── fetch-artifact.py
│       ├── provision.py
│       └── shell-cd.json
├── public/
│   ├── brand/
│   │   ├── logo-inter-rapidisimo.svg
│   │   └── simbolo-inter-rapidisimo.svg
│   ├── fonts/
│   │   └── prospero/
│   │       ├── Prospero-Bold.ttf
│   │       ├── Prospero-BoldItalic.ttf
│   │       ├── Prospero-Regular.ttf
│   │       ├── Prospero-RegularItalic.ttf
│   │       ├── Prospero-SemiBold.ttf
│   │       └── Prospero-SemiBoldItalic.ttf
│   └── texturas/
│       ├── colombia-claro.svg
│       └── colombia-oscuro.svg
├── scripts/
│   ├── release/
│   │   ├── ci-build.sh
│   │   ├── ci-manifest.mjs
│   │   ├── plan-guard.py
│   │   ├── shell-release.sh
│   │   └── test_plan_guard.py
│   ├── orquestar-mf.mjs
│   └── validar-devops.mjs
├── src/
│   ├── app/
│   │   ├── core/
│   │   │   ├── autenticacion/
│   │   │   │   ├── config/
│   │   │   │   │   └── endpoints-autenticacion.config.ts
│   │   │   │   ├── enums/
│   │   │   │   │   └── estado-sesion.enum.ts
│   │   │   │   ├── guards/
│   │   │   │   │   └── sesion-shell.guard.ts
│   │   │   │   ├── models/
│   │   │   │   │   └── sesion-shell.model.ts
│   │   │   │   ├── services/
│   │   │   │   │   ├── cierre-sesion.service.spec.ts
│   │   │   │   │   ├── cierre-sesion.service.ts
│   │   │   │   │   ├── sesion-shell.service.spec.ts
│   │   │   │   │   └── sesion-shell.service.ts
│   │   │   │   └── tokens/
│   │   │   │       └── navegacion-externa.token.ts
│   │   │   ├── carga/
│   │   │   │   ├── models/
│   │   │   │   │   └── referencia-carga.model.ts
│   │   │   │   └── services/
│   │   │   │       ├── carga-shell.service.spec.ts
│   │   │   │       └── carga-shell.service.ts
│   │   │   ├── config/
│   │   │   │   └── conexion-portal.providers.ts
│   │   │   ├── interceptors/
│   │   │   │   ├── orquestacion-local.interceptor.spec.ts
│   │   │   │   └── orquestacion-local.interceptor.ts
│   │   │   ├── menu/
│   │   │   │   ├── models/
│   │   │   │   │   ├── contribucion-menu-mf.model.ts
│   │   │   │   │   └── menu-compuesto.model.ts
│   │   │   │   ├── services/
│   │   │   │   │   ├── menu-shell.service.spec.ts
│   │   │   │   │   └── menu-shell.service.ts
│   │   │   │   ├── utils/
│   │   │   │   │   ├── contexto-menu.util.spec.ts
│   │   │   │   │   └── contexto-menu.util.ts
│   │   │   │   └── validators/
│   │   │   │       ├── generated/
│   │   │   │       │   ├── menu-mf.validator.d.mts
│   │   │   │       │   └── menu-mf.validator.mjs
│   │   │   │       ├── menu-mf.validator.spec.ts
│   │   │   │       └── menu-mf.validator.ts
│   │   │   ├── microfrontends/
│   │   │   │   ├── catalogo/
│   │   │   │   │   ├── config/
│   │   │   │   │   │   └── endpoints-catalogo.config.ts
│   │   │   │   │   ├── enums/
│   │   │   │   │   │   └── tipo-entrada-catalogo.enum.ts
│   │   │   │   │   ├── guards/
│   │   │   │   │   │   └── acceso-mf.guard.ts
│   │   │   │   │   ├── models/
│   │   │   │   │   │   └── catalogo-mf.model.ts
│   │   │   │   │   └── services/
│   │   │   │   │       ├── catalogo-mf.service.spec.ts
│   │   │   │   │       └── catalogo-mf.service.ts
│   │   │   │   ├── ciclo-de-vida/
│   │   │   │   │   ├── enums/
│   │   │   │   │   │   └── estado-activacion-mf.enum.ts
│   │   │   │   │   ├── models/
│   │   │   │   │   │   └── activacion-mf.model.ts
│   │   │   │   │   └── services/
│   │   │   │   │       ├── orquestador-mf.service.spec.ts
│   │   │   │   │       └── orquestador-mf.service.ts
│   │   │   │   ├── federacion/
│   │   │   │   │   ├── models/
│   │   │   │   │   │   └── runtime-federacion.model.ts
│   │   │   │   │   ├── services/
│   │   │   │   │   │   ├── cargador-remoto.service.spec.ts
│   │   │   │   │   │   └── cargador-remoto.service.ts
│   │   │   │   │   ├── tokens/
│   │   │   │   │   │   └── federacion.token.ts
│   │   │   │   │   └── validators/
│   │   │   │   │       ├── modulo-mf.validator.spec.ts
│   │   │   │   │       └── modulo-mf.validator.ts
│   │   │   │   └── models/
│   │   │   │       └── definicion-mf.model.ts
│   │   │   ├── mock/
│   │   │   │   └── conexion-portal-local.providers.ts
│   │   │   ├── modales/
│   │   │   │   ├── models/
│   │   │   │   │   └── modal-pendiente.model.ts
│   │   │   │   └── services/
│   │   │   │       ├── modales-shell.service.spec.ts
│   │   │   │       └── modales-shell.service.ts
│   │   │   ├── navegacion/
│   │   │   │   ├── constants/
│   │   │   │   │   └── rutas-shell.constants.ts
│   │   │   │   ├── services/
│   │   │   │   │   ├── navegacion-shell.service.spec.ts
│   │   │   │   │   └── navegacion-shell.service.ts
│   │   │   │   ├── utils/
│   │   │   │   │   └── rutas-shell.util.ts
│   │   │   │   └── validators/
│   │   │   │       ├── ruta-interna.validator.spec.ts
│   │   │   │       └── ruta-interna.validator.ts
│   │   │   ├── notificaciones/
│   │   │   │   ├── models/
│   │   │   │   │   └── notificacion-portal.model.ts
│   │   │   │   └── services/
│   │   │   │       ├── notificaciones-shell.service.spec.ts
│   │   │   │       └── notificaciones-shell.service.ts
│   │   │   └── tema/
│   │   │       ├── constants/
│   │   │       │   └── tema.constants.ts
│   │   │       └── services/
│   │   │           ├── tema-shell.service.spec.ts
│   │   │           └── tema-shell.service.ts
│   │   ├── features/
│   │   │   ├── acceso/
│   │   │   │   ├── constants/
│   │   │   │   │   └── mf-acceso.constants.ts
│   │   │   │   └── pages/
│   │   │   │       └── acceso-page/
│   │   │   │           ├── acceso-page.component.css
│   │   │   │           ├── acceso-page.component.html
│   │   │   │           ├── acceso-page.component.spec.ts
│   │   │   │           └── acceso-page.component.ts
│   │   │   ├── inicio/
│   │   │   │   ├── components/
│   │   │   │   │   ├── bienvenida-inicio/
│   │   │   │   │   │   ├── bienvenida-inicio.component.css
│   │   │   │   │   │   ├── bienvenida-inicio.component.html
│   │   │   │   │   │   └── bienvenida-inicio.component.ts
│   │   │   │   │   └── tarjeta-inicio/
│   │   │   │   │       ├── tarjeta-inicio.component.css
│   │   │   │   │       ├── tarjeta-inicio.component.html
│   │   │   │   │       └── tarjeta-inicio.component.ts
│   │   │   │   ├── models/
│   │   │   │   │   └── aplicaciones-inicio.model.ts
│   │   │   │   ├── pages/
│   │   │   │   │   └── inicio-page/
│   │   │   │   │       ├── inicio-page.component.css
│   │   │   │   │       ├── inicio-page.component.html
│   │   │   │   │       ├── inicio-page.component.spec.ts
│   │   │   │   │       └── inicio-page.component.ts
│   │   │   │   └── inicio.routes.ts
│   │   │   └── microfrontend/
│   │   │       ├── pages/
│   │   │       │   └── microfrontend-page/
│   │   │       │       ├── microfrontend-page.component.css
│   │   │       │       ├── microfrontend-page.component.html
│   │   │       │       ├── microfrontend-page.component.spec.ts
│   │   │       │       └── microfrontend-page.component.ts
│   │   │       └── microfrontend.routes.ts
│   │   ├── layout/
│   │   │   ├── components/
│   │   │   │   ├── barra-superior/
│   │   │   │   │   ├── barra-superior.component.css
│   │   │   │   │   ├── barra-superior.component.html
│   │   │   │   │   ├── barra-superior.component.spec.ts
│   │   │   │   │   └── barra-superior.component.ts
│   │   │   │   ├── ruta-no-encontrada/
│   │   │   │   │   ├── ruta-no-encontrada.component.css
│   │   │   │   │   ├── ruta-no-encontrada.component.html
│   │   │   │   │   └── ruta-no-encontrada.component.ts
│   │   │   │   └── sidebar/
│   │   │   │       ├── models/
│   │   │   │       │   └── panel-sidebar.model.ts
│   │   │   │       ├── utils/
│   │   │   │       │   ├── rama-sidebar.util.spec.ts
│   │   │   │       │   └── rama-sidebar.util.ts
│   │   │   │       ├── sidebar.component.css
│   │   │   │       ├── sidebar.component.html
│   │   │   │       ├── sidebar.component.spec.ts
│   │   │   │       └── sidebar.component.ts
│   │   │   └── shell-layout/
│   │   │       ├── shell-layout.component.css
│   │   │       ├── shell-layout.component.html
│   │   │       ├── shell-layout.component.spec.ts
│   │   │       └── shell-layout.component.ts
│   │   ├── shared/
│   │   │   ├── assets/
│   │   │   │   └── esquina-acceso.svg
│   │   │   ├── components/
│   │   │   │   ├── estado-contenido/
│   │   │   │   │   ├── constants/
│   │   │   │   │   │   └── estado-contenido.constants.ts
│   │   │   │   │   ├── enums/
│   │   │   │   │   │   ├── estado-contenido.enum.ts
│   │   │   │   │   │   └── variante-accion-estado-contenido.enum.ts
│   │   │   │   │   ├── estado-contenido.component.css
│   │   │   │   │   ├── estado-contenido.component.html
│   │   │   │   │   ├── estado-contenido.component.spec.ts
│   │   │   │   │   └── estado-contenido.component.ts
│   │   │   │   ├── indicador-carga/
│   │   │   │   │   ├── indicador-carga.component.css
│   │   │   │   │   ├── indicador-carga.component.html
│   │   │   │   │   ├── indicador-carga.component.spec.ts
│   │   │   │   │   └── indicador-carga.component.ts
│   │   │   │   ├── modal/
│   │   │   │   │   ├── constants/
│   │   │   │   │   │   └── modal.constants.ts
│   │   │   │   │   ├── modal-recorte.svg
│   │   │   │   │   ├── modal.component.css
│   │   │   │   │   ├── modal.component.html
│   │   │   │   │   ├── modal.component.spec.ts
│   │   │   │   │   └── modal.component.ts
│   │   │   │   └── notificaciones/
│   │   │   │       ├── components/
│   │   │   │       │   ├── bandeja-notificaciones/
│   │   │   │       │   │   ├── bandeja-notificaciones.component.css
│   │   │   │       │   │   ├── bandeja-notificaciones.component.html
│   │   │   │       │   │   ├── bandeja-notificaciones.component.spec.ts
│   │   │   │       │   │   └── bandeja-notificaciones.component.ts
│   │   │   │       │   ├── campana-notificaciones/
│   │   │   │       │   │   ├── campana-notificaciones.component.css
│   │   │   │       │   │   ├── campana-notificaciones.component.html
│   │   │   │       │   │   ├── campana-notificaciones.component.spec.ts
│   │   │   │       │   │   └── campana-notificaciones.component.ts
│   │   │   │       │   └── item-notificacion/
│   │   │   │       │       ├── constants/
│   │   │   │       │       │   └── nivel-notificacion.constants.ts
│   │   │   │       │       ├── item-notificacion.component.css
│   │   │   │       │       ├── item-notificacion.component.html
│   │   │   │       │       ├── item-notificacion.component.spec.ts
│   │   │   │       │       └── item-notificacion.component.ts
│   │   │   │       └── models/
│   │   │   │           └── notificacion-vista.model.ts
│   │   │   ├── constants/
│   │   │   │   └── iconos.constants.ts
│   │   │   ├── directives/
│   │   │   │   ├── foco-dialogo/
│   │   │   │   │   └── foco-dialogo.directive.ts
│   │   │   │   └── scrollbar-auto-hide/
│   │   │   │       ├── constants/
│   │   │   │       │   └── scrollbar.constants.ts
│   │   │   │       ├── scrollbar-auto-hide.directive.spec.ts
│   │   │   │       └── scrollbar-auto-hide.directive.ts
│   │   │   └── utils/
│   │   │       └── preferencias-portal.util.ts
│   │   ├── app.component.html
│   │   ├── app.component.ts
│   │   ├── app.config.ts
│   │   ├── app.routes.spec.ts
│   │   └── app.routes.ts
│   ├── ConfigDevOps/
│   │   └── environment.ts
│   ├── environments/
│   │   ├── environment.development.ts
│   │   ├── environment.prod.ts
│   │   ├── environment.qa.ts
│   │   └── environment.ts
│   ├── styles/
│   │   ├── tokens/
│   │   │   ├── caos.tokens.css
│   │   │   └── conecta.tokens.css
│   │   ├── acciones.css
│   │   ├── estado-contenido.css
│   │   ├── scrollbar.css
│   │   └── tipografia.css
│   ├── bootstrap.ts
│   ├── index.html
│   ├── main.ts
│   └── styles.css
├── tools/
│   └── generar-validadores.mjs
├── .editorconfig
├── .gitattributes
├── .gitignore
├── .npmrc
├── .prettierignore
├── .prettierrc
├── angular.json
├── azure-pipelines.yml
├── eslint.config.mjs
├── federation.config.mjs
├── karma.conf.cjs
├── package-lock.json
├── package.json
├── playwright.config.ts
├── playwright.login.config.ts
├── README.md
├── tsconfig.app.json
├── tsconfig.federation.json
├── tsconfig.json
└── tsconfig.spec.json
```

</details>

### Organización del código

| Carpeta            | Responsabilidad                                                                                              |
| ------------------ | ------------------------------------------------------------------------------------------------------------ |
| `src/app/core`     | Catálogo, carga federada, ciclo de vida, navegación, menú y servicios globales.                              |
| `src/app/layout`   | Composición del portal, sidebar, barra superior y adaptación de rutas desconocidas.                          |
| `src/app/shared`   | Componentes visuales reutilizables de modal, carga, estado de contenido y notificaciones y gestión del foco. |
| `src/app/features` | Inicio, acceso público y página que aloja el MF seleccionado.                                                |
| `src/styles`       | Tokens CAOS, tipografía y roles DATOS en CSS.                                                                |
| `public/fonts`     | Archivos originales de Prospero.                                                                             |
| `public/brand`     | Logotipos SVG de la marca.                                                                                   |
| `tools`            | Generador del validador del menú interno de los MF, definido por `@inter/mf-contrato`.                       |
| `e2e`              | Escenarios de navegación y orquestación en navegador, con un remoto de prueba en `e2e/fixtures`.             |
| `docs`             | Arquitectura, integración de MF y del login, CI/CD, despliegue, MF `gestion-de-procesos` y validación.       |

El [orquestador](src/app/core/microfrontends/ciclo-de-vida/services/orquestador-mf.service.ts) monta el MF y aplica la primera actualización del contexto antes de habilitar sus efectos. Al salir, retira sus contribuciones y descarta los resultados tardíos. Los grupos internos del MF se despliegan dentro del menú. Los catálogos del portal se recorren por niveles. El [ejemplo de menú contextual](docs/integracion-mf.md#menú-con-rutas-parametrizadas) muestra cómo declarar rutas como `informacion/:id`.

La carga global bloquea la interacción durante la operación y cede temporalmente la vista a los modales. Los MF envían notificaciones mediante `servicios.notificaciones`. La campana muestra los pendientes, deduplica los avisos y conserva su lectura en memoria hasta que termina la sesión.

## ⚙️ Requisitos previos y bases de datos

- Git, Node.js 24 y npm 11.17.0. El proyecto usa Angular 22.2.7 y el CLI 22.2.8 con TypeScript en modo estricto. [package.json](package.json) define los scripts y [package-lock.json](package-lock.json) fija la instalación.
- Acceso al feed **CONECTA** de Azure Artifacts para `@inter/mf-contrato@1.2.0` y `@inter/iconos-conecta@1.0.0`. El [archivo del proyecto](.npmrc) asocia `@inter` al registro. Las credenciales se configuran en el perfil del usuario o mediante CI.
- Chrome para Karma y Chromium de Playwright para las pruebas de navegador. La carpeta `.vscode` contiene configuración de desarrollo para Visual Studio Code.
- El modo `mf-local` funciona sin la base del portal. Para comprobar permisos con el BFF se requieren .NET 10, el MS de Administración con su base MySQL de prueba y una integración de credenciales técnicas. Las conexiones y el ORM pertenecen al MS.

## 🚀 Inicio rápido y despliegue local

| Componente en Azure Repos                                                                                                                         | Dirección local                           | Responsabilidad                                                         |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- | ----------------------------------------------------------------------- |
| [Shell](https://dev.azure.com/interrapidisimo/IA%20-%20Conecta/_git/Angular_Conecta_Portal_Datos_Shell?version=GBDesarrollo)                      | http://127.0.0.1:4210/                    | Inicio, búsqueda, menú lateral de CAOS, perfil y carga de aplicaciones. |
| [Login](https://dev.azure.com/interrapidisimo/IA%20-%20Conecta/_git/Angular_Conecta_Portal_Datos_Login_MF?version=GBDesarrollo)                   | http://127.0.0.1:4312/                    | Ingreso público en `/ingresar`.                                         |
| [Administración](https://dev.azure.com/interrapidisimo/IA%20-%20Conecta/_git/Angular_Conecta_Portal_Datos_Administracion_MF?version=GBDesarrollo) | http://127.0.0.1:4313/                    | Gestión de catálogos y aplicaciones en `/aplicaciones/administracion`.  |
| [BFF del Shell](https://dev.azure.com/interrapidisimo/IA%20-%20Conecta/_git/DOTNET_Conecta_Portal_Datos_Shell_BFF)                                | https://localhost:7300/api                | Devuelve la sesión y el menú autorizado.                                |
| [MS de Administración](https://dev.azure.com/interrapidisimo/IA%20-%20Conecta/_git/DOTNET_Conecta_Portal_Datos_Administracion_MS)                 | https://localhost:7298/api/administracion | Mantiene el catálogo de DATOS.                                          |
| [Auditoría](https://dev.azure.com/interrapidisimo/IA%20-%20Conecta/_git/Angular_Conecta_Portal_Datos_Auditoria_MF)                                | http://127.0.0.1:4314/                    | Consulta el historial de cambios en su propio servicio.                 |

Con acceso al feed y a la rama `Desarrollo` se puede iniciar el host desde una carpeta vacía.

```sh
git clone --branch Desarrollo https://dev.azure.com/interrapidisimo/IA%20-%20Conecta/_git/Angular_Conecta_Portal_Datos_Shell
cd Angular_Conecta_Portal_Datos_Shell
npm ci
```

### Prueba de un MF por puerto

Con el puerto `4210` libre, abrir una terminal en el repositorio del MF elegido. Para Administración, ejecutar desde `Angular_Conecta_Portal_Datos_Administracion_MF` lo siguiente.

```sh
npm ci
npm start
```

Cuando responda [el manifiesto de Administración](http://127.0.0.1:4313/remoteEntry.json), dejar esa terminal abierta y ejecutar en otra desde `Angular_Conecta_Portal_Datos_Shell` el siguiente comando.

```sh
npm run start:mf -- 4313
```

En [Inicio](http://127.0.0.1:4210/inicio), abrir **Desarrollo local** y seleccionar el MF. También se puede entrar directamente en [Administración](http://127.0.0.1:4210/aplicaciones/administracion). El [lanzador](scripts/orquestar-mf.mjs) toma el nombre del manifiesto y genera la ruta. Para probar otro MF, cambiar el puerto. El servidor del MF debe permitir la carga desde `http://127.0.0.1:4210`.

El Shell simula el perfil y el menú de una aplicación en memoria. El montaje, los guards y la navegación son reales. Cerrar sesión devuelve al Inicio local. Esta prueba funciona sin BFF, Login ni registro del MF en el catálogo.

**Las llamadas propias del MF siguen activas.** Para consultar datos se necesita la API del equipo o una simulación de sus respuestas. Una escritura contra un servicio real puede modificar la base configurada.

### Prueba de la sesión y los permisos

1. Preparar el [BFF y Administración](docs/inicio-datos.md#integración-con-el-bff) y comprobar que el aplicativo esté registrado con la URL de su manifiesto y el permiso de acceso correspondiente.
2. Detener el servidor de la prueba anterior y ejecutar `npm start` desde el Shell. En [Inicio](http://127.0.0.1:4210/inicio) se verán las aplicaciones del perfil autorizado.
3. Para probar el ingreso público, iniciar el [MF Login](http://127.0.0.1:4312/) en otra terminal. Con una sesión válida, [Ingresar](http://127.0.0.1:4210/ingresar) devuelve a Inicio. El flujo completo con Microsoft requiere Kong y el proveedor de identidad.

El BFF exige `CNT_SES.R` para consultar sesión y menú. Obtiene la jerarquía de Administración y filtra los elementos inactivos, las aplicaciones sin permiso y los grupos que quedan vacíos. El rol `CNT_ADM.A` cubre la lectura `CNT_ADM.R` del mismo aplicativo. El MS de Administración exige `CNT_ADM.A` para escribir.

## 🔐 Configuración, secretos y cadenas de conexión

El host importa [environment.ts](src/environments/environment.ts). [angular.json](angular.json) sustituye el archivo por perfil. El servidor `serve-original` utiliza `127.0.0.1:4210` con `npm start`. El servidor de Playwright utiliza `127.0.0.1:4410` y requiere el puerto libre.

| Perfil                   | Archivo seleccionado                                                                      | Comando                                   |
| ------------------------ | ----------------------------------------------------------------------------------------- | ----------------------------------------- |
| Desarrollo local con BFF | [environment.development.ts](src/environments/environment.development.ts)                 | `npm start` o `npm run build:development` |
| MF por puerto            | [Proveedores de orquestación local](src/app/core/mock/conexion-portal-local.providers.ts) | `npm run start:mf -- 4313`                |
| DevOps                   | [ConfigDevOps/environment.ts](src/ConfigDevOps/environment.ts)                            | `npm run build:devops`                    |
| QA                       | [environment.qa.ts](src/environments/environment.qa.ts)                                   | `npm run build:qa`                        |
| Producción               | [environment.prod.ts](src/environments/environment.prod.ts)                               | `npm run build`                           |

| Campo        | Uso                                                                                                                                                     |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `production` | Vale `false` en desarrollo local y QA y `true` en DevOps y producción.                                                                                  |
| `apiBaseUrl` | Base del BFF sin barra final. En local es `https://localhost:7300/api`. En cada ambiente se debe usar la base pública configurada para el BFF de DATOS. |
| `urlLoginMf` | En desarrollo es `http://127.0.0.1:4312/remoteEntry.json`. En el dominio publicado se prevé `/mf/conecta-portal-datos-login/remoteEntry.json`.          |

El [pipeline](azure-pipelines.yml) conserva los nombres del grupo [Portal Datos Shell - CI](docs/ci-cd.md#grupos-de-variables-library). Asigna `shell_url_api_configuracion_<ambiente>` a `SHELL_URL_BFF_<AMBIENTE>`. El [script de CI](scripts/release/ci-build.sh) selecciona esa base y `SHELL_URL_LOGIN_MF_<AMBIENTE>` para Desarrollo, QA o Producción. El [validador](scripts/validar-devops.mjs) rechaza marcadores pendientes. Las rutas de ingreso y salida de Kong son relativas al origen.

Las conexiones MySQL pertenecen al MS de Administración. El BFF configura los clientes de identidad e integración. El Shell conserva en `localStorage` solo las [preferencias](src/app/shared/utils/preferencias-portal.util.ts) `conecta.portalDatos.tema` y `conecta.portalDatos.sidebarColapsado`. Perfil, catálogo y avisos permanecen en memoria. En desarrollo, los servicios consultados por el navegador deben aceptar `http://127.0.0.1:4210` mediante CORS.

## 📡 Endpoints y servicios expuestos o consumidos

### Rutas del navegador

El [enrutador de Angular](src/app/app.routes.ts) separa las vistas públicas del área protegida. Estas rutas muestran pantallas y no representan controladores HTTP.

| Ruta                                 | Comportamiento                                                                            |
| ------------------------------------ | ----------------------------------------------------------------------------------------- |
| `/ingresar`                          | El guard omite el Login si la sesión sigue activa.                                        |
| `/sesion-no-disponible`              | Permite reintentar la verificación o abrir la pantalla de ingreso.                        |
| `/` y `/inicio`                      | Muestran la bienvenida, los accesos y el número de aplicaciones visibles.                 |
| `/aplicaciones` y `/catalogo`        | Muestran el listado completo autorizado. La segunda ruta conserva los enlaces anteriores. |
| `/catalogo/:catalogoId`              | Abre la rama solicitada con el código público del catálogo.                               |
| `/aplicaciones/:mfId` y sus subrutas | Comprueban disponibilidad y cargan el MF. Las subrutas conservan el componente anfitrión. |
| `/aplicacion-no-disponible`          | Informa que falta acceso o que el aplicativo está deshabilitado.                          |
| `**`                                 | Presenta el estado de ruta desconocida.                                                   |

Inicio y el menú lateral muestran los catálogos de primer nivel de `datos.gobiernos` en el orden de `ObtenerMenuAutorizado`. Cada catálogo agrupa las opciones de `hijos`. Los títulos y descripciones corresponden a los configurados en Administración. Los iconos se resuelven mediante `@inter/iconos-conecta`.

El botón de la bienvenida conduce a `/aplicaciones`. La búsqueda utiliza el nombre y la descripción originales de cada aplicación y los nombres de sus catálogos superiores. La [guía de Inicio](docs/inicio-datos.md#inicio-del-portal) explica cómo comprobar la navegación y los permisos.

### 📊 Tabla general de endpoints y servicios

| Método | Ruta o recurso                     | Responsable                     | Función                          | Autorización                            | Entrada          | Respuesta               |
| ------ | ---------------------------------- | ------------------------------- | -------------------------------- | --------------------------------------- | ---------------- | ----------------------- |
| GET    | `/api/shell/ObtenerSesionActual`   | `ObtenerSesionActualEndpoint`   | Verificar identidad              | `CNT_SES.R`                             | Sin cuerpo       | `200` perfil            |
| GET    | `/api/shell/ObtenerMenuAutorizado` | `ObtenerMenuAutorizadoEndpoint` | Obtener menú autorizado          | `CNT_SES.R`                             | Sin cuerpo       | `200` `datos.gobiernos` |
| GET    | `urlLoginMf`                       | Native Federation               | Descargar el manifiesto de Login | Acceso público                          | URL configurada  | `200` JSON              |
| GET    | `url` del aplicativo               | Native Federation               | Cargar el MF elegido             | Entrada autorizada y activa en el Shell | URL del catálogo | `200` JSON              |
| GET    | `/datos/auth/login`                | Kong, desde Login               | Iniciar la autenticación         | Ingreso público                         | Navegación       | Redirección             |
| POST   | `/datos/auth/salir`                | Kong, desde el Shell            | Cerrar la sesión del portal      | Cookie de sesión                        | Formulario vacío | Retorno al ingreso      |

### 📑 Detalle de endpoints y servicios

Las llamadas de ejemplo usan el BFF con un certificado HTTPS de confianza y una sesión de desarrollo. La consulta del menú también requiere la credencial técnica y el MS de Administración. Las respuestas contienen datos ficticios.

#### GET /api/shell/ObtenerSesionActual

[SesionShellService](src/app/core/autenticacion/services/sesion-shell.service.ts) consulta `ObtenerSesionActualEndpoint` con el permiso `CNT_SES.R`, sin cuerpo ni parámetros. Reutiliza el perfil confirmado y comparte la solicitud si ya hay una en curso. El [guard](src/app/core/autenticacion/guards/sesion-shell.guard.ts) dirige al ingreso ante `401` y permite reintentar ante otros errores. Una identidad válida sin permiso recibe `403`.

**Respuesta `200 OK`**

```json
{
  "exitoso": true,
  "tipo": 1,
  "datos": {
    "id": "datos-local",
    "nombre": "Administrador de DATOS",
    "correo": null
  },
  "mensaje": null,
  "codigoError": null,
  "errores": null
}
```

```bash
curl -i -X GET 'https://localhost:7300/api/shell/ObtenerSesionActual'
```

#### GET /api/shell/ObtenerMenuAutorizado

[CatalogoMfService](src/app/core/microfrontends/catalogo/services/catalogo-mf.service.ts) consulta `ObtenerMenuAutorizadoEndpoint` con `CNT_SES.R`, sin cuerpo ni parámetros. El BFF filtra por los roles del usuario. Un árbol vacío es válido. El Shell consulta el menú al entrar, al volver a Inicio desde un MF o al reintentar tras un fallo. El guard utiliza el árbol cargado y espera las actualizaciones en curso.

Un `401` cancela la sesión del Shell. Si una dependencia devuelve una respuesta inválida (`502`) o no está disponible (`503`), se puede reintentar la carga del menú.

**Respuesta `200 OK` para una sesión con acceso a Administración**

```json
{
  "exitoso": true,
  "tipo": 1,
  "datos": {
    "gobiernos": [
      {
        "id": "configuracion",
        "tipo": "catalogo",
        "etiqueta": "Configuración",
        "descripcion": "Herramientas de configuración del portal.",
        "icono": "blocks",
        "activo": true,
        "hijos": [
          {
            "id": "administracion",
            "tipo": "microfrontend",
            "etiqueta": "Administración del sistema",
            "descripcion": "Administra los catálogos y las aplicaciones del portal.",
            "icono": "network",
            "activo": true,
            "url": "http://127.0.0.1:4313/remoteEntry.json"
          }
        ]
      }
    ]
  },
  "mensaje": null,
  "codigoError": null,
  "errores": null
}
```

```bash
curl -i -X GET 'https://localhost:7300/api/shell/ObtenerMenuAutorizado'
```

#### GET del manifiesto de Login

La [definición pública](src/app/features/acceso/constants/mf-acceso.constants.ts) utiliza `urlLoginMf` sin depender del catálogo. El servidor local entrega a Native Federation el manifiesto de `conecta-portal-datos-login` con estado `200` y la exposición `./montar`. La petición pública no lleva cuerpo.

```bash
curl -i -X GET 'http://127.0.0.1:4312/remoteEntry.json'
```

#### GET del manifiesto de una aplicación

El [guard de acceso](src/app/core/microfrontends/catalogo/guards/acceso-mf.guard.ts) comprueba la entrada antes de descargar el remoto. El [cargador](src/app/core/microfrontends/federacion/services/cargador-remoto.service.ts) resuelve la URL del catálogo y solicita el manifiesto sin cuerpo. El servidor responde con `200` y JSON. El runtime carga los módulos indicados y verifica `./montar`. La URL y los archivos del manifiesto pueden cambiar con cada despliegue.

Ejemplo para Administración tras autorizar `CNT_ADM.R` o `CNT_ADM.A` en el catálogo de desarrollo. El permiso sobre el catálogo es independiente de la disponibilidad HTTP del archivo estático.

```bash
curl -i -X GET 'http://127.0.0.1:4313/remoteEntry.json'
```

#### GET /datos/auth/login

El MF Login inicia la navegación pública a Kong, sin cuerpo ni parámetros. La respuesta inicia las redirecciones de identidad. En Bash, con `ORIGEN_PORTAL` definido como el origen HTTPS del portal sin barra final, se puede inspeccionar la primera respuesta. El ingreso interactivo requiere el navegador.

```bash
curl -i -X GET "${ORIGEN_PORTAL:?Definir el origen HTTPS del portal}/datos/auth/login"
```

#### POST /datos/auth/salir

El Shell expone `servicios.sesion.cerrar()` a cada MF activo mediante `@inter/mf-contrato@1.2.0`. El botón **Cerrar sesión** puede solicitar la misma salida que el perfil. Una instancia retirada ya no puede iniciar el cierre.

[CierreSesionService](src/app/core/autenticacion/services/cierre-sesion.service.ts) envía a Kong un formulario vacío en el mismo origen y limpia el perfil y el catálogo locales. La sesión del portal se cierra y el navegador regresa a `/ingresar`. La cuenta de Microsoft conserva su sesión. El [flujo de ingreso y salida](docs/integracion-login.md#sesión-y-acceso-a-aplicaciones) describe las responsabilidades de cada componente.

**Esta petición cierra la sesión utilizada.** El ejemplo requiere `ORIGEN_PORTAL` y un archivo de cookies de una sesión de prueba. La variable `ARCHIVO_COOKIES` indica su ruta local. El archivo debe quedar fuera del repositorio. La respuesta es una redirección, sin contrato JSON.

```bash
curl -i -X POST "${ORIGEN_PORTAL:?Definir el origen HTTPS del portal}/datos/auth/salir" \
  --cookie "${ARCHIVO_COOKIES:?Definir la ruta del archivo de prueba}" \
  --data ''
```

## 🧪 Pruebas

### Comandos del proyecto

| Comando                                     | Propósito                                                         |
| ------------------------------------------- | ----------------------------------------------------------------- |
| `npm start`                                 | Servidor de desarrollo en el puerto 4210 con BFF.                 |
| `npm run start:mf -- 4313`                  | Orquestación de un remoto en el puerto indicado sin BFF ni Login. |
| `npm run build`                             | Producción tras sustituir los marcadores del perfil.              |
| `npm run watch`                             | Compilación de desarrollo con seguimiento de cambios.             |
| `npm test`                                  | Pruebas unitarias con Karma y Jasmine en ChromeHeadless.          |
| `npm run lint`                              | Reglas de TypeScript y Angular en `src` y `e2e`.                  |
| `npm run typecheck`                         | Comprobación de tipos de la aplicación sin emitir archivos.       |
| `npm run test:e2e`                          | Pruebas Playwright con servidor propio en el puerto 4410.         |
| `npm run format:check`                      | Comprueba el formato de los archivos incluidos.                   |
| `npm run format`                            | Aplica el formato a los archivos incluidos.                       |
| `npm run build:development`                 | Compilación local con los puertos de DATOS.                       |
| `npm run build:qa` / `npm run build:devops` | Entrega con el perfil ya configurado.                             |
| `npm run test:login`                        | Integración con el artefacto del Login en el puerto 4410.         |
| `npm run validadores:verificar`             | Verifica el validador del esquema de menú publicado.              |
| `npm run validadores:generar`               | Regenera el validador después de actualizar el contrato.          |

El proyecto utiliza `@angular/build:karma`, Jasmine y ChromeHeadless. El último comando agrega el informe de cobertura.

```sh
npm run typecheck
npm run lint
npm run format:check
npm test
npm test -- --code-coverage
```

### Pruebas en Chromium

```sh
npx playwright install chromium
npm run test:e2e
```

Playwright inicia su propio servidor en el puerto **4410**. Las pruebas interceptan sesiones, catálogos y recursos de ejemplo, pero utilizan el runtime de Native Federation. La suite de integración con Login consume el artefacto compilado del repositorio hermano, con sus dependencias instaladas. Se ejecuta después de liberar `4410`.

```sh
npm --prefix ../Angular_Conecta_Portal_Datos_Login_MF run build:development
npm run test:login
```

La [prueba de integración](docs/integracion-login.md#verificación) intercepta la salida a Kong y simula el retorno a `/inicio`. La autenticación con Microsoft se verifica por separado en un dominio configurado.

## 📦 Despliegue y CI/CD

El [pipeline](azure-pipelines.yml) comprueba tipos, lint, formato, pruebas, compilación y E2E. Selecciona `devops` para `Desarrollo`, `qa` para `QA` y `production` para `Produccion`. El disparador por rama excluye `docs/*` y `*.md`. La validación de PR depende de las políticas de Azure Repos.

Tras sustituir los marcadores del perfil de producción se genera `dist/conecta-portal-datos-shell/browser/` con el siguiente comando.

```sh
npm run build
```

El artefacto de entrega se llama `shell-dist`. La [plantilla de despliegue](pipelines/release/shell-cd.json) mantiene desactivados los disparadores automáticos de los tres ambientes. La [guía de CI/CD](docs/ci-cd.md) y la [guía de operación](docs/despliegue.md) describen las conexiones de servicio, infraestructura y permisos necesarios.

### Publicar un MF nuevo

1. Acordar el código público, el permiso de acceso y la ruta de la API con los responsables de DATOS.
2. Exponer `./montar` y comprobar la carga con el [contrato de integración](docs/integracion-mf.md).
3. Comprobar el manifiesto y sus módulos desde el host del portal y configurar el canje para la API cuando corresponda.
4. Registrar la entrada en Administración y comprobar el acceso con y sin permiso. La [guía de incorporación](docs/guia-embeber-portal.md) detalla el orden de los cambios.

## 🛠️ Dependencias y librerías clave

El [manifiesto](package.json) define el rango o la versión solicitada. La columna «Resuelta» corresponde a [package-lock.json](package-lock.json) para esta revisión.

| Paquete                                 | Uso                  | Declarada | Resuelta | Función                                                                                |
| --------------------------------------- | -------------------- | --------- | -------- | -------------------------------------------------------------------------------------- |
| `@angular-architects/native-federation` | Ejecución            | `22.2.5`  | `22.2.5` | Inicializa la federación y carga los módulos remotos.                                  |
| `@angular/common`                       | Ejecución            | `22.2.7`  | `22.2.7` | Proporciona HttpClient para las peticiones a la API.                                   |
| `@angular/compiler`                     | Ejecución            | `22.2.7`  | `22.2.7` | Suministra el compilador de plantillas de Angular.                                     |
| `@angular/core`                         | Ejecución            | `22.2.7`  | `22.2.7` | Gestiona componentes, señales e inyección de dependencias.                             |
| `@angular/platform-browser`             | Ejecución            | `22.2.7`  | `22.2.7` | Arranca Angular y vincula la aplicación al DOM del navegador.                          |
| `@angular/router`                       | Ejecución            | `22.2.7`  | `22.2.7` | Resuelve las rutas del portal y sus guardas.                                           |
| `@inter/iconos-conecta`                 | Ejecución            | `1.0.0`   | `1.0.0`  | Resuelve claves y carga grupos de iconos bajo demanda.                                 |
| `@inter/mf-contrato`                    | Ejecución            | `1.2.0`   | `1.2.0`  | Define el módulo de montaje y el intercambio de contexto y servicios entre Shell y MF. |
| `@lucide/angular`                       | Ejecución            | `1.89.0`  | `1.89.0` | Representa los iconos de Lucide en las plantillas Angular.                             |
| `es-module-shims`                       | Ejecución            | `^2.8.0`  | `2.8.4`  | Da soporte a los mapas de importación empleados por la federación.                     |
| `rxjs`                                  | Ejecución            | `~7.8.0`  | `7.8.2`  | Gestiona los flujos observables y sus suscripciones.                                   |
| `tslib`                                 | Ejecución            | `^2.3.0`  | `2.9.1`  | Proporciona las funciones auxiliares del JavaScript emitido por TypeScript.            |
| `@angular/build`                        | Desarrollo y pruebas | `22.2.8`  | `22.2.8` | Compila la aplicación y proporciona los builders de Angular.                           |
| `@angular/cli`                          | Desarrollo y pruebas | `22.2.8`  | `22.2.8` | Ejecuta los comandos ng de desarrollo, compilación y pruebas.                          |
| `@angular/compiler-cli`                 | Desarrollo y pruebas | `22.2.7`  | `22.2.7` | Compila las plantillas con TypeScript y comprueba sus tipos.                           |
| `@eslint/js`                            | Desarrollo y pruebas | `^10.0.1` | `10.0.1` | Aporta las reglas base de JavaScript para ESLint.                                      |
| `@playwright/test`                      | Desarrollo y pruebas | `^1.65.1` | `1.65.1` | Organiza los escenarios de navegador y sus aserciones.                                 |
| `@types/jasmine`                        | Desarrollo y pruebas | `~6.0.0`  | `6.0.0`  | Declara los tipos de los casos y las aserciones de Jasmine.                            |
| `ajv`                                   | Desarrollo y pruebas | `^8.17.1` | `8.20.0` | Genera los validadores del esquema de menú antes de la ejecución.                      |
| `angular-eslint`                        | Desarrollo y pruebas | `^22.8.0` | `22.8.0` | Analiza componentes y plantillas de Angular.                                           |
| `istanbul-lib-instrument`               | Desarrollo y pruebas | `^6.0.3`  | `6.0.3`  | Instrumenta JavaScript para la medición de cobertura.                                  |
| `jasmine-core`                          | Desarrollo y pruebas | `~6.3.0`  | `6.3.0`  | Ejecuta las especificaciones, los espías y las aserciones unitarias.                   |
| `karma`                                 | Desarrollo y pruebas | `~6.4.0`  | `6.4.4`  | Orquesta las pruebas de Angular en el navegador.                                       |
| `karma-chrome-launcher`                 | Desarrollo y pruebas | `~3.2.0`  | `3.2.0`  | Inicia Chrome para las pruebas de Karma.                                               |
| `karma-coverage`                        | Desarrollo y pruebas | `~2.2.0`  | `2.2.1`  | Recoge métricas de cobertura y genera informes.                                        |
| `karma-jasmine`                         | Desarrollo y pruebas | `~5.1.0`  | `5.1.0`  | Conecta el ejecutor de Karma con Jasmine.                                              |
| `karma-jasmine-html-reporter`           | Desarrollo y pruebas | `~2.3.0`  | `2.3.0`  | Permite presentar los resultados de Jasmine en HTML.                                   |
| `prettier`                              | Desarrollo y pruebas | `^3.8.1`  | `3.10.1` | Comprueba y aplica las reglas de formato del repositorio.                              |
| `typescript`                            | Desarrollo y pruebas | `~6.0.2`  | `6.0.3`  | Comprueba los tipos de la aplicación y las pruebas.                                    |
| `typescript-eslint`                     | Desarrollo y pruebas | `^8.74.0` | `8.74.0` | Incorpora el analizador y las reglas de TypeScript para ESLint.                        |

## ⚠️ Solución de problemas frecuentes

| Síntoma                             | Verificación                                                                                                                                       |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm ci` devuelve `E401`            | Revisar el acceso del usuario al feed privado y renovar la autenticación sin modificar el paquete.                                                 |
| `start:mf` no encuentra el remoto   | Verificar el puerto y que `remoteEntry.json` declare `name` y exponga `./montar`.                                                                  |
| Aparece `/sesion-no-disponible`     | Con `npm start`, comprobar el BFF en `7300`, la confianza del certificado, CORS y el permiso `CNT_SES.R`.                                          |
| Inicio no muestra aplicaciones      | Consultar `datos.gobiernos` y revisar los roles y la actividad de cada rama. Un catálogo vacío puede coincidir con una sesión válida.              |
| Una aplicación no carga             | Verificar `remoteEntry.json` y sus módulos por separado. Los avisos de importación dinámica de Vite se deben contrastar con las respuestas de red. |
| No aparecen los mapas de TypeScript | El perfil de desarrollo optimiza scripts y desactiva `sourceMap.scripts`. Para depurar, se puede habilitar temporalmente y reiniciar `npm start`.  |
| Falla la compilación de entrega     | Revisar el grupo de variables del ambiente y sustituir los marcadores antes de ejecutar el script.                                                 |

## 📞 Contacto y soporte

El repositorio pertenece al proyecto [IA - Conecta](https://dev.azure.com/interrapidisimo/IA%20-%20Conecta) de Azure DevOps. Para reportar una incidencia en [Azure Boards](https://dev.azure.com/interrapidisimo/IA%20-%20Conecta/_workitems), conviene indicar el repositorio `Angular_Conecta_Portal_Datos_Shell`, la rama, el perfil, la ruta, los pasos de reproducción y el resultado observado. Los registros y las capturas deben excluir credenciales, cookies, datos personales y tokens.

### Documentación complementaria

| Documento                                                  | Para qué sirve                                                                                                          |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| [Arquitectura](docs/arquitectura.md)                       | Responsabilidades, federación, catálogo, rutas, servicios globales y estilos.                                           |
| [Integración de MF](docs/integracion-mf.md)                | Registrar y desarrollar una aplicación compatible con `@inter/mf-contrato`.                                             |
| [Despliegue y operación](docs/despliegue.md)               | Ambiente, arquitectura de CloudFront, CSP, publicación de un release, vuelta atrás, alarmas y WAF.                      |
| [CI/CD](docs/ci-cd.md)                                     | CI `Angular_Conecta_Portal_Datos_Shell`, release por ambiente, variables, registro automático del release y requisitos. |
| [Guía para embeber un portal](docs/guia-embeber-portal.md) | Paso a paso para que otro equipo publique su portal como MF dentro del Shell, con ramas y pipelines.                    |
| [MF gestion-de-procesos](docs/gestion-de-procesos.md)      | Diferencias entre el ejemplo de CONECTA y la integración local de Administración en DATOS.                              |
| [Integración del login](docs/integracion-login.md)         | Ingreso por Kong, sesión, guards, salida por `POST` y pruebas del MF Login en el Shell.                                 |
| [Validación del portal](docs/validacion-portal.md)         | Qué comprueba cada suite, cómo repetir los recorridos y qué falta comprobar en un entorno publicado.                    |
