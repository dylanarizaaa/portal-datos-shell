# Incorporar una aplicación a Portal Datos

Esta guía explica cómo incorporar un microfrontend de negocio al menú. El [Login](integracion-login.md) se configura como remoto público mediante `urlLoginMf`. El [recorrido de Administración](gestion-de-procesos.md) sirve de referencia para DATOS.

## 1. Definir la identidad del producto

Acuerda con quienes gestionan el catálogo, los permisos y la plataforma dónde se verá la aplicación y quién puede abrirla. El ejemplo utiliza un producto ficticio llamado Envíos.

| Dato                    | Ejemplo                       | Quién lo usa                                                                         |
| ----------------------- | ----------------------------- | ------------------------------------------------------------------------------------ |
| Código de la aplicación | `envios`                      | El BFF lo devuelve como `id` de la hoja y el Shell construye `/aplicaciones/envios`. |
| Nombre federado         | `conecta-portal-datos-envios` | Native Federation identifica el remoto a partir del manifiesto.                      |
| Nombre visible          | Envíos                        | Inicio, menú y búsqueda.                                                             |
| Catálogo padre          | GUID de un catálogo existente | Administración usa `catalogoId` para ubicar la hoja.                                 |
| Permiso de lectura      | `LOG_ENV.R`                   | El BFF de DATOS filtra el árbol por `rolAcceso`.                                     |
| URL publicada propuesta | `/mf/envios/remoteEntry.json` | El navegador descarga el manifiesto desde el host del Shell.                         |
| Módulo expuesto         | `./montar`                    | El Shell obtiene la función `montar` y, si se define, el `menu` del producto.        |

El código público debe ser único en el árbol y mantenerse estable para preservar las URL. El nombre federado puede ser diferente. Administración usa `administracion` y `conecta-portal-datos-administracion`, respectivamente. La API de cada producto debe comprobar sus propios permisos, incluso si se abre desde un menú autorizado.

## 2. Preparar el proyecto

Revisa el [archivo de dependencias](../package.json), el [archivo de bloqueo](../package-lock.json) y la [federación del Shell](../federation.config.mjs) antes de fijar las versiones del remoto.

| Herramienta                   | Versión de referencia                                        |
| ----------------------------- | ------------------------------------------------------------ |
| Node.js / npm                 | 24.19 / 11.17.0 (las del Shell)                              |
| Angular (si tu MF es Angular) | **22.2.7** (`core`, `common`, `platform-browser`, `router`)  |
| rxjs / tslib                  | 7.8.2 / 2.9.1                                                |
| Native Federation             | `@angular-architects/native-federation` 22.2.5               |
| Contrato                      | `@inter/mf-contrato` **1.2.0** para menús y cierre de sesión |

Configura el ámbito `@inter` con el [feed del proyecto](../.npmrc) y autentica a la persona o al agente en Azure Artifacts. Mantén las credenciales fuera del repositorio. Para instalar el contrato en tu proyecto y comparar las versiones con las del Shell, ejecuta lo siguiente.

```sh
npm install --save-exact @inter/mf-contrato@1.2.0
npm ls @angular/core rxjs tslib
```

## 3. Exponer el remoto

En un proyecto Angular configura `federation.config.mjs`. Este ejemplo adapta la [configuración de Administración](https://dev.azure.com/interrapidisimo/IA%20-%20Conecta/_git/Angular_Conecta_Portal_Datos_Administracion_MF?path=/federation.config.mjs&version=GBDesarrollo). Ajusta la ruta al archivo de entrada que compila tu producto.

```js
import {
  withNativeFederation,
  fromPackageJson,
} from '@angular-architects/native-federation/config';
import { MODULO_EXPUESTO } from '@inter/mf-contrato';

export default withNativeFederation({
  name: 'conecta-portal-datos-envios',
  exposes: { [MODULO_EXPUESTO]: './src/app/core/integracion-shell/montar.ts' },
  shared: fromPackageJson({
    singleton: true,
    strictVersion: true,
    requiredVersion: 'auto',
    build: 'package',
  }).patch(['@angular/*'], { includeSecondaries: { keepAll: true } }),
  skip: [
    '@inter/mf-contrato',
    '@inter/iconos-conecta',
    '@lucide/angular',
    'rxjs/ajax',
    'rxjs/fetch',
    'rxjs/testing',
    'rxjs/webSocket',
  ],
  features: { denseChunking: true, denseExternals: true, strictImports: false },
});
```

El contrato y los iconos se empaquetan en el consumidor. Para las dependencias compartidas verifica la compatibilidad de versiones en cada entrega. El ejemplo completo del [módulo de montaje](integracion-mf.md#exportar-el-contrato) muestra cómo crear la vista, manejar eventos y retirar los recursos.

### Ciclo de vida

1. Exporta `montar` como función con nombre. Devuelve una promesa de `Montaje` cuando la aplicación pueda recibir el contexto. Si falla, libera los recursos que alcanzaste a crear.
2. Mantén `actualizar` síncrona y devuelve `undefined`. Aplica los cambios de ruta y tema a la instancia existente. El Shell habilita sus servicios después de la primera actualización.
3. Usa las capacidades opcionales de `ServiciosShell` solo mientras el montaje esté vigente. Si el remoto también se abre de forma independiente, define el comportamiento cuando no estén disponibles.
4. Haz `desmontar` idempotente. Retira nodos, estilos propios, escuchas, temporizadores y solicitudes. Comprueba qué ocurre si el usuario abandona el MF durante la carga.

### Navegación, tema y recursos

- El Shell controla la URL. Solicita navegación interna por `servicios.navegacion` y procesa `rutaBase` y `rutaActual`. Para submenús con identificadores consulta [rutas parametrizadas](integracion-mf.md#menú-con-rutas-parametrizadas).
- Aplica `contexto.tema` en la raíz del MF mediante `data-caos-theme`. Hereda los tokens CAOS y la tipografía del Shell. Limita los estilos propios al contenedor y evita duplicar fuentes o alterar el documento anfitrión.
- Calcula la base de imágenes y otros recursos desde el módulo remoto, por ejemplo con `import.meta.url`. Prueba un prefijo `/mf/envios/` y comprueba que los módulos y recursos siguen siendo accesibles.
- Si el producto consume una API propia, acuerda la ruta de mismo origen, audiencia, cliente autorizado y tratamiento de `401` y `403`. El Shell no entrega tokens al MF.

## 4. Probar la aplicación

Para revisar el montaje, inicia el producto en `4320` y comprueba `http://127.0.0.1:4320/remoteEntry.json`. Ejecuta `npm run start:mf -- 4320` desde el Shell. Esta prueba simula el perfil y el menú sin registrar el producto. Las API propias del MF se mantienen activas.

Para validar el menú real, prepara el [arranque integrado](inicio-datos.md#integración-con-el-bff). La cuenta necesita `CNT_SES.R` para el BFF y `CNT_ADM.A` para crear aplicaciones. Abre [Administración](http://127.0.0.1:4210/aplicaciones/administracion), elige el catálogo y crea la aplicación. También se puede usar `POST https://localhost:7298/api/administracion/CrearMicrofrontend`. La operación escribe en la base configurada. Sustituye el GUID, la URL y el permiso del ejemplo por los valores del producto.

```json
{
  "codigo": "envios",
  "nombre": "Envíos",
  "descripcion": "Consulta y seguimiento de envíos.",
  "urlEntrada": "http://127.0.0.1:4320/remoteEntry.json",
  "icono": "package",
  "orden": 0,
  "catalogoId": "11111111-1111-4111-8111-111111111111",
  "rolAcceso": "LOG_ENV.R"
}
```

El alta crea una entrada activa y devuelve `201` con el identificador en `datos.id`. El permiso se provisiona por separado en Keycloak. Para reproducir este ejemplo añade `LOG_ENV.R` a la identidad simulada del BFF, reinícialo y vuelve a Inicio. En un ambiente de entrega sustituye la dirección local por el manifiesto servido desde el host del portal.

## 5. Coordinar la primera entrega

| Responsable         | Comprobación antes de activar el registro                                                                                                                                  |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Equipo del producto | Compila el remoto, conserva el manifiesto y los recursos de la misma versión, verifica pruebas, compatibilidad del contrato y recuperación de una versión anterior.        |
| Identidad y API     | Verifica el permiso de menú en el cliente de DATOS y la autorización de las operaciones del producto con identidades de distintos perfiles.                                |
| Plataforma          | Prepara el origen del producto, la ruta `/mf/<código>/*`, el enrutamiento de API, políticas de caché y cabeceras. Revisa la política de contenido con los recursos reales. |
| Administración      | Registra el código, catálogo, orden, icono, manifiesto y permiso. Si se interrumpe la entrega de un remoto registrado, puede desactivar la entrada desde la aplicación.    |
| Equipo del Shell    | Comprueba la navegación, el montaje, la visibilidad según permisos y los servicios compartidos. Coordina un cambio del Shell solo si varía su código o configuración.      |

Una modificación del catálogo se recoge al actualizar el árbol. Un origen nuevo o un cambio de rutas puede necesitar previamente una entrega de infraestructura. Revisa el [flujo de CI/CD](ci-cd.md) y la [preparación de la plataforma](despliegue.md). El YAML contempla `Desarrollo`, `QA` y `Produccion`. Verifica las ramas y políticas efectivas de cada repositorio antes de planificar una promoción.

## 6. Validar el resultado

- [ ] El manifiesto responde con JSON y expone `./montar`. Los módulos se sirven como JavaScript desde rutas válidas.
- [ ] El perfil con acceso encuentra la tarjeta y el menú. La URL directa y la recarga funcionan. El perfil sin permiso no monta la aplicación.
- [ ] Los botones Atrás y Adelante, el menú contextual, el cambio de tema, el teclado y el diseño móvil funcionan sin duplicar elementos.
- [ ] Al regresar a Inicio se liberan los servicios de la instancia y se consulta de nuevo el catálogo.
- [ ] Un error de descarga ofrece reintentar. Los errores de la API del producto se tratan según su significado.
- [ ] La entrega identifica el commit y el artefacto del producto, y el equipo conoce el procedimiento para volver a la versión compatible.

## Diagnóstico

| Síntoma                                 | Qué comprobar                                                                                                         |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Falta la tarjeta                        | `datos.gobiernos`, cliente de roles, permiso del MF, estado del registro y de cada antecesor.                         |
| Se abre una ruta de error               | Código público de la hoja, coincidencia de la URL y catálogo vigente de la sesión.                                    |
| El manifiesto abre pero el MF falla     | Nombre federado, directorio del manifiesto, `./montar`, versiones compartidas y módulos solicitados por el navegador. |
| El menú no aparece                      | Esquema del contrato, enlaces de la misma activación y rutas ambiguas.                                                |
| Aparecen estilos duplicados             | Recursos globales cargados por el MF, ámbito CSS y limpieza al desmontar.                                             |
| Funciona en local y falla en el dominio | Prefijo del remoto, caché, enrutamiento de archivos frente a navegación y configuración de la API compilada.          |

Para repetir los escenarios automáticos consulta la [validación del portal](validacion-portal.md).
