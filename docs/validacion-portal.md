# Validación del portal

Los comandos se ejecutan desde `Angular_Conecta_Portal_Datos_Shell` salvo indicación expresa. La [guía de arranque](inicio-datos.md) explica cómo preparar las dependencias de cada prueba.

| Recorrido         | Qué utiliza                                                                            | Qué permite verificar                                                                                   |
| ----------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Pruebas unitarias | Karma, Jasmine y ChromeHeadless                                                        | Comportamientos de componentes, servicios y validadores del Shell.                                      |
| `test:e2e`        | Chromium, Shell real y respuestas controladas                                          | Navegación, ciclo de vida, estados de UI y permisos del árbol simulado.                                 |
| `test:login`      | Chromium y artefacto real del Login                                                    | Montaje del MF también en móvil, temas, recursos y retorno simulado desde Kong.                         |
| MF por puerto     | Shell, MF real y perfil `mf-local`                                                     | Montaje, navegación y tema sin consultar al BFF ni levantar Login.                                      |
| Integración local | Shell, BFF, integración de Keycloak, Administración, MySQL e identidades de desarrollo | Menú filtrado, acceso a las aplicaciones y permisos de escritura.                                       |
| Entorno publicado | Dominio, orígenes, Kong, Keycloak y Microsoft                                          | Autenticación real, aislamiento de sesiones, permisos, rutas y cierre. Requiere un ambiente disponible. |

## Comprobación local del 16 de diciembre de 2026

En la revisión de la documentación se ejecutaron las siguientes pruebas sobre el código del Shell en `bb617a0`. Para el ingreso se usó la compilación de desarrollo disponible en la carpeta del Login, cuyo repositorio estaba en `a00d4bf`.

| Verificación                                                                  | Resultado                                                                  |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `npm run test:e2e`                                                            | 90 pruebas aprobadas con datos y remotos controlados.                      |
| `npm run test:login`                                                          | 28 pruebas aprobadas con el Login compilado y navegación a Kong simulada.  |
| `python -I -B scripts/release/test_plan_guard.py`                             | 17 pruebas aprobadas sobre planes de ejemplo, sin aplicar infraestructura. |
| `npm run validadores:verificar`, `npm run typecheck` y `npm run format:check` | Finalizaron sin errores.                                                   |

Estas ejecuciones cubren el Shell y su integración con Login. La sesión real con Microsoft, el funcionamiento de Kong en el dominio de DATOS y las escrituras en MySQL requieren verificaciones independientes.

## Validar una copia local

Usa Node.js 24, el feed CONECTA configurado y Chrome para las pruebas unitarias. En PowerShell o Bash, ejecuta cada comando después del éxito del anterior.

```sh
npm ci
npm run typecheck
npm run lint
npm run format:check
npm test
npm run build:development
npx playwright install chromium
npm run test:e2e
```

`npm run lint` incluye `validadores:verificar`. Playwright inicia y cierra el servidor del Shell en `127.0.0.1:4410`. No reutiliza servidores en ese puerto. Si las pruebas fallan, revisa `test-results/` y las trazas que conserve Playwright. Para repetir un archivo concreto, por ejemplo el de Inicio, usa `npm run test:e2e -- e2e/inicio.spec.ts`.

## Integrar el Login

En la carpeta del Shell, con sus dependencias instaladas y el puerto `4410` libre, prepara la compilación del repositorio hermano.

```sh
npm --prefix ../Angular_Conecta_Portal_Datos_Login_MF ci
npm --prefix ../Angular_Conecta_Portal_Datos_Login_MF run build:development
npm run test:login
```

[La suite de integración](../e2e/integracion-login/login.spec.ts) carga el artefacto real desde `dist/conecta-portal-datos-login-mf/browser` mediante interceptación de red. Sustituye la navegación a `/datos/auth/login` por una respuesta controlada. Comprueba el botón, el destino y el retorno, sin introducir credenciales de Microsoft. Los escenarios de fallo intencional pueden producir advertencias del runtime. Verifica el resultado de cada prueba.

## Cobertura del Shell

| Área                                                                                                                                                                                     | Escenarios que conviene repetir                                                                        |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| [Arranque y salida](../e2e/arranque-cierre.spec.ts) y [acceso](../e2e/acceso-aplicaciones.spec.ts)                                                                                       | Sesión ausente, servicio indisponible, URL sin permiso, recuperación y envío del formulario de salida. |
| [Inicio](../e2e/inicio.spec.ts), [catálogo](../e2e/catalogo-api.spec.ts) y [jerarquía](../e2e/catalogo-jerarquia.spec.ts)                                                                | Bienvenida de Datos, buscador, grupos anidados, cambios de acceso y catálogo vacío.                    |
| [Barra contraída](../e2e/sidebar-colapsado.spec.ts), [ramas](../e2e/sidebar-rama.spec.ts) y [selección](../e2e/sidebar-seleccion.spec.ts)                                                | Navegación por teclado, selección por URL, uso con puntero y preferencias de escritorio.               |
| [Orquestación](../e2e/orquestacion.spec.ts), [navegación](../e2e/navegacion.spec.ts), [menú contextual](../e2e/menu-contextual.spec.ts) y [recuperación](../e2e/recuperacion-mf.spec.ts) | Carga real del módulo de prueba, cambios de contexto, rutas profundas, reintentos y desmontaje.        |
| [Diseño](../e2e/diseno-shell.spec.ts), [acciones](../e2e/acciones.spec.ts) y [desplazamiento](../e2e/scrollbar.spec.ts)                                                                  | Contraste, foco visible, adaptación del contenido y comportamiento del desplazamiento.                 |
| [Modal](../e2e/modal.spec.ts) y [cuenta y notificaciones](../e2e/cuenta-notificaciones.spec.ts)                                                                                          | Respuestas del diálogo, foco, publicaciones de los MF, lectura y cierre de paneles.                    |

## Catálogo y permisos locales

Con el [arranque integrado](inicio-datos.md#integración-con-el-bff), se pueden comprobar las dos respuestas del BFF desde PowerShell.

```powershell
$bff = 'https://localhost:7300/api/shell'
(Invoke-RestMethod "$bff/ObtenerSesionActual").datos
(Invoke-RestMethod "$bff/ObtenerMenuAutorizado").datos.gobiernos
```

Comparar los nombres y el orden del primer nivel con las tarjetas de Inicio y el menú lateral. Abrir una rama con varias aplicaciones y contrastar sus opciones con `hijos`. Comprobar que un subcatálogo sigue dentro de su padre y que el enlace para volver recupera el nivel anterior. En una rama con una única aplicación autorizada, la tarjeta debe conservar el nombre del catálogo y abrir el MF directamente.

Buscar una aplicación por palabras de su `etiqueta`, de su `descripcion` y del nombre de un catálogo superior. Al realizar la misma búsqueda desde otra rama, la aplicación debe quedar fuera de los resultados. Con un cambio de nombre en Administración, volver a Inicio desde el MF y comprobar que la tarjeta y el buscador utilizan el nuevo texto.

Mantén `CNT_SES.R` en el BFF. Ajusta los permisos de prueba en el servicio indicado, reinícialo y vuelve a cargar el portal. Restaura los perfiles originales al terminar. El token técnico con el que el BFF consulta el árbol debe conservar su permiso de lectura.

| Servicio y permisos del usuario                             | Resultado esperado                                                                |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------- |
| BFF con solo `CNT_SES.R`                                    | Sesión válida y menú vacío si ninguna aplicación requiere ese permiso.            |
| BFF con `CNT_SES.R` y `CNT_ADM.R`                           | Administración visible cuando la entrada y sus padres están activos.              |
| BFF con permisos de productos y sin acceso a Administración | Solo aparecen ramas autorizadas. La URL directa de Administración no monta el MF. |
| MS con `CNT_ADM.R`                                          | Se permiten consultas y se deniegan escrituras.                                   |
| MS con `CNT_ADM.A`                                          | Se permiten consultas y edición.                                                  |

Consulta el [recorrido de Administración](gestion-de-procesos.md#probar-en-local). Las [capturas de referencia](inicio-datos.md#vistas-verificadas-en-local) proceden de una sesión simulada. Una tarjeta visible confirma el acceso a la entrada del catálogo. Para comprobar la aplicación se necesita su remoto disponible.

## Entorno publicado

Cuando exista un entorno de DATOS, registra rama, commit, compilación, identificador de entrega, fecha, navegador y perfil de permisos. Evita incluir tokens, cookies, contraseñas o datos personales. Comprueba los siguientes puntos y registra los que no se pudieron ejecutar.

1. Abre `/ingresar` sin sesión. Continúa con Microsoft y confirma el retorno al dominio de DATOS en `/inicio`.
2. Comprueba `<apiBaseUrl>/shell/ObtenerSesionActual` y `<apiBaseUrl>/shell/ObtenerMenuAutorizado` con dos identidades de distintos permisos. Revisa qué ramas pueden abrir por tarjeta, menú y URL directa.
3. Recarga `/aplicaciones/administracion`, comprueba su manifiesto y recorre los remotos publicados de Gobierno de Datos.
4. Repite los recorridos de teclado, tema, contraste y diseño móvil. Confirma el retorno a Inicio y la actualización del catálogo.
5. Cierra la sesión y abre de nuevo una ruta privada. Comprueba la invalidación en el gateway y que el navegador no reutiliza el perfil anterior.

Los resultados históricos de CONECTA no acreditan estos pasos para Portal Datos. Guarda la evidencia de cada despliegue junto a la ejecución correspondiente.
