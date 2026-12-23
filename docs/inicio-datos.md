# Ejecutar el portal DATOS

Para verificar el montaje de un microfrontend basta con el Shell y el remoto elegido. Para comprobar qué puede ver cada usuario hace falta el BFF de DATOS conectado al MS de Administración. El Login se inicia al probar la pantalla pública de ingreso.

| Proyecto                                         | Dirección local                                                     | Función                                                           |
| ------------------------------------------------ | ------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `Angular_Conecta_Portal_Datos_Shell`             | [Inicio](http://127.0.0.1:4210/inicio)                              | Consulta el perfil y el catálogo y monta cada microfrontend.      |
| `Angular_Conecta_Portal_Datos_Login_MF`          | [Ingreso](http://127.0.0.1:4210/ingresar)                           | Sirve `conecta-portal-datos-login` desde el puerto 4312.          |
| `Angular_Conecta_Portal_Datos_Administracion_MF` | [Administración](http://127.0.0.1:4210/aplicaciones/administracion) | Sirve `conecta-portal-datos-administracion` desde el puerto 4313. |
| `Angular_Conecta_Portal_Datos_Auditoria_MF`      | [Manifiesto](http://127.0.0.1:4314/remoteEntry.json)                | Consulta el historial de cambios del portal.                      |
| `DOTNET_Conecta_Portal_Datos_Shell_BFF`          | [Swagger del BFF](https://localhost:7300/swagger)                   | Devuelve el perfil y filtra el menú por roles.                    |
| `DOTNET_Conecta_Portal_Datos_Administracion_MS`  | [Swagger de Administración](https://localhost:7298/swagger)         | Consulta y gestiona los catálogos y las aplicaciones.             |

## Nombres de los frontends

| Componente     | Proyecto Angular y paquete npm           | Nombre en Native Federation           |
| -------------- | ---------------------------------------- | ------------------------------------- |
| Shell          | `conecta-portal-datos-shell`             | `conecta-portal-datos-shell`          |
| Login          | `conecta-portal-datos-login-mf`          | `conecta-portal-datos-login`          |
| Administración | `conecta-portal-datos-administracion-mf` | `conecta-portal-datos-administracion` |

El nombre federado identifica cada remoto. En la integración con el BFF, la ruta de una aplicación se genera a partir del código registrado en Administración. El Login está fuera del catálogo y su dirección procede de `urlLoginMf`.

## Probar un MF sin BFF ni Login

El ejemplo utiliza Administración. Se necesita Git, Node.js 24, npm 11 y acceso de lectura al feed CONECTA en Azure Artifacts. Los comandos se ejecutan con el puerto `4210` libre.

### Preparar los repositorios

Clonar una sola vez los proyectos que falten desde [IA - Conecta](https://dev.azure.com/interrapidisimo/IA%20-%20Conecta). Los dos comandos siguientes se ejecutan desde la misma carpeta.

```sh
git clone --branch Desarrollo https://dev.azure.com/interrapidisimo/IA%20-%20Conecta/_git/Angular_Conecta_Portal_Datos_Shell
git clone --branch Desarrollo https://dev.azure.com/interrapidisimo/IA%20-%20Conecta/_git/Angular_Conecta_Portal_Datos_Administracion_MF
```

### Abrir Administración

1. En una terminal, desde `Angular_Conecta_Portal_Datos_Administracion_MF`, ejecutar `npm ci` la primera vez y luego `npm start`. Esperar a que [el manifiesto](http://127.0.0.1:4313/remoteEntry.json) responda con JSON.
2. En una segunda terminal, desde `Angular_Conecta_Portal_Datos_Shell`, ejecutar `npm ci` la primera vez. Para iniciar el Shell con ese MF, ejecutar lo siguiente.

   ```sh
   npm run start:mf -- 4313
   ```

3. Abrir [Inicio](http://127.0.0.1:4210/inicio), entrar en **Desarrollo local** y seleccionar la aplicación. Recargar [la URL directa](http://127.0.0.1:4210/aplicaciones/administracion) para comprobar el guard y el montaje. Al cerrar sesión se vuelve al inicio de la prueba.

El [lanzador](../scripts/orquestar-mf.mjs) lee el manifiesto servido en `127.0.0.1` y comprueba la exposición de `./montar`. El Shell genera una sesión y un menú temporal en memoria. No se modifica el catálogo compartido. Para probar otro MF, cambiar el número por su puerto, por ejemplo `npm run start:mf -- 4314` para Auditoría. El servidor del remoto debe permitir la carga de los módulos desde el origen del Shell.

El MF se comunica con su propia API. Si Administración muestra **No pudimos cargar el menú** dentro del portal, el montaje ya ocurrió. Para consultar el árbol hay que disponer del MS de Administración o simular las respuestas del producto. Una escritura con un servicio real modifica su base de datos.

## Integración con el BFF

Este recorrido permite probar permisos, menú dinámico y comunicación entre servicios. Detener el Shell del recorrido anterior, conservar el MF elegido e instalar el SDK de .NET 10. El certificado local de desarrollo debe ser de confianza.

### 1. Preparar Administración

Desde [DOTNET_Conecta_Portal_Datos_Administracion_MS](https://dev.azure.com/interrapidisimo/IA%20-%20Conecta/_git/DOTNET_Conecta_Portal_Datos_Administracion_MS), seguir la guía del servicio para preparar MySQL, las migraciones y las conexiones de lectura y escritura en su archivo local. Usar una base de prueba y ejecutar desde la raíz del repositorio lo siguiente.

```sh
dotnet run --project Conecta.Portal.Datos.Administracion.Api -c Debug --launch-profile Administracion
```

Para comprobar la presencia de Administración en el menú se necesita un catálogo activo con un MF de código `administracion`, permiso `CNT_ADM.R` y manifiesto `http://127.0.0.1:4313/remoteEntry.json`. Si falta, una cuenta con permiso de escritura puede registrarlo mediante [Swagger del MS](https://localhost:7298/swagger) o el MF del primer recorrido. Los pasos de alta se describen en la [guía de integración](guia-embeber-portal.md).

### 2. Preparar el BFF

En [DOTNET_Conecta_Portal_Datos_Shell_BFF](https://dev.azure.com/interrapidisimo/IA%20-%20Conecta/_git/DOTNET_Conecta_Portal_Datos_Shell_BFF), copiar `Conecta.Portal.Datos.Shell.Api/appsettings.Local.ejemplo.json` a `appsettings.Local.json` en el mismo directorio. El perfil simulado solo se admite en Debug con ambiente Development y solicitudes locales sin cabecera `Authorization`. No se deben versionar los archivos locales.

La simulación del usuario permite consultar su perfil. El ejemplo local incluye `CNT_SES.R`, `CNT_ADM.R` y `CNT_AUD.R`. El cliente de usuario para el canje es `account-datos-canje`.

Para el menú, el BFF solicita una credencial a la Lambda de integración de Keycloak. En `Development` se configura `datos-shell-bff` como cliente técnico en `IntegracionKeycloak:ClientId`. La variable `IntegracionKeycloak__ClientId` permite sustituirlo por ambiente. El token técnico debe ser aceptado por Administración y permitir la lectura del menú. `Administracion:BaseUrl` apunta a `https://localhost:7298/api/administracion`.

Para una prueba aislada, `IntegracionKeycloak:BaseUrl` puede apuntar a un simulador compatible con `GET /token/{client_id}`, como detalla el [README del BFF](https://dev.azure.com/interrapidisimo/IA%20-%20Conecta/_git/DOTNET_Conecta_Portal_Datos_Shell_BFF?path=/README.md&version=GBDesarrollo). La emisión real y el valor esperado de `azp` técnico (`datos-shell-bff`) se deben comprobar con la Lambda del ambiente.

En otra terminal, desde la raíz del BFF, ejecutar lo siguiente.

```sh
dotnet run --project Conecta.Portal.Datos.Shell.Api -c Debug --launch-profile Shell
```

Comprobar el [perfil](https://localhost:7300/api/shell/ObtenerSesionActual) y el [menú](https://localhost:7300/api/shell/ObtenerMenuAutorizado) con la identidad de prueba. El menú solo contiene entradas activas y autorizadas. Una respuesta satisfactoria con `datos.gobiernos` vacío puede ser correcta.

### 3. Abrir el portal

Ejecutar `npm start` desde la raíz del Shell. En [Inicio](http://127.0.0.1:4210/inicio), abrir una aplicación incluida en el menú y volver al inicio. La vista del portal se actualiza con los permisos vigentes al consultar de nuevo el menú. Para comprobar el ingreso público, seguir la [guía del Login](integracion-login.md).

### Inicio del portal

En Inicio, comparar las tarjetas junto al mapa de Colombia con el primer nivel de `datos.gobiernos` de la respuesta de `ObtenerMenuAutorizado`. Deben coincidir con el menú lateral en nombre y orden. El BFF determina qué catálogos aparecen según la sesión.

Por ejemplo, si «Productos de datos» pertenece a «Gobierno de Datos», Inicio muestra «Gobierno de Datos». Al abrir ese catálogo se ven sus hijos, entre ellos «Productos de datos». Si en toda la rama solo hay una aplicación autorizada, la tarjeta del catálogo permite abrirla directamente.

El botón de bienvenida abre [Todas las aplicaciones](http://127.0.0.1:4210/aplicaciones) y muestra el total de aplicaciones activas y autorizadas. Los enlaces anteriores a `/catalogo` siguen llevando a ese listado.

El navegador recuerda el tema y el estado del menú de escritorio de DATOS por separado de CONECTA. Para ampliar el menú contraído, usa el botón sobre el selector de tema. En móvil, el menú empieza cerrado.

Para buscar, usar **Ctrl + K** o **Cmd + K** y escribir parte del nombre o la descripción registrados en Administración, o el nombre de un catálogo superior. Dentro de un grupo, la búsqueda solo recorre sus aplicaciones. **Enter** abre una coincidencia única y **Escape** limpia el campo.

### Vistas verificadas en local

| Pantalla       | Escritorio                                                                                                                                           | Móvil                                                                         |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Ingreso        | [Microsoft y mapa](vistas-datos/login.png)                                                                                                           | [Ingreso](vistas-datos/login-movil.png)                                       |
| Inicio         | [Oscuro](vistas-datos/inicio.png) · [Claro](vistas-datos/inicio-claro.png) · [Perfil con dos aplicaciones](vistas-datos/inicio-reducido.png)         | [Inicio](vistas-datos/inicio-movil.png) · [Menú](vistas-datos/menu-movil.png) |
| Catálogo       | [Todas las aplicaciones](vistas-datos/catalogo.png) · [Productos de datos](vistas-datos/productos.png) · [Gobierno de Datos](vistas-datos/datos.png) |                                                                               |
| Administración | [Explorador](vistas-datos/admin.png) · [Editor](vistas-datos/admin-editor.png)                                                                       | [Explorador](vistas-datos/admin-movil.png)                                    |

Las capturas ilustran el diseño con datos simulados de una prueba anterior. Para verificar los textos, el orden y los niveles de las tarjetas se utiliza la respuesta vigente de `ObtenerMenuAutorizado`.

### Si el portal no arranca

| Síntoma                            | Verificación                                                                                                                                                                            |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| El lanzador no encuentra el MF     | Comprobar el puerto, `remoteEntry.json` y la exposición `./montar`. El puerto es el del MF.                                                                                             |
| El montaje falla en el navegador   | Revisar CORS para `http://127.0.0.1:4210`, la carga de los módulos, el contrato y las dependencias compartidas.                                                                         |
| El Shell vuelve al ingreso         | En el perfil integrado, un `401` del BFF lleva a `/ingresar`. Revisar el perfil de desarrollo y el origen.                                                                              |
| El perfil responde y el menú falla | Revisar el cliente técnico, la emisión del token y la respuesta de Administración. Un `503` indica indisponibilidad y un `502` puede indicar rechazo del token técnico.                 |
| El catálogo aparece vacío          | Verificar `rolAcceso`, los roles del usuario y la actividad de la aplicación y de sus antecesores.                                                                                      |
| No aparece Login                   | Una sesión activa redirige a Inicio. Para revisar la pantalla está disponible [Login independiente](http://127.0.0.1:4312/) o la [prueba integrada](integracion-login.md#verificación). |

## Preparar el despliegue

- Confirmar la base pública del BFF y la del MS de Administración, la publicación de los remotos y el origen configurado en cada ambiente. No publicar direcciones de loopback.
- Coordinar con Arquitectura las rutas `/datos/auth/login` y `/datos/auth/salir`, la cookie `__Host-datos`, la audiencia `servicios-datos` y el cliente técnico de DATOS. Estos datos se deben verificar en el dominio publicado.
- Verificar la sesión y el menú con `CNT_SES.R` y los permisos de cada aplicación. En Administración, `CNT_ADM.R` permite consultar y `CNT_ADM.A` permite editar.
- Consultar [CI/CD](ci-cd.md) y [despliegue](despliegue.md) para validar el artefacto, los grupos de variables y la entrega de los remotos.
