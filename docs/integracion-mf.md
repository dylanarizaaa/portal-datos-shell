# Integración de un microfrontend

El límite de integración es la API pública de `@inter/mf-contrato`. La versión 1.2.0 incorpora la solicitud opcional de cierre de sesión. Los MF que usan 1.0.0 o 1.1.0 siguen siendo compatibles. El MF importa los tipos y enums del paquete, exporta un módulo federado en `./montar` y recibe el contexto y las capacidades del portal por parámetros.

> Para el recorrido completo de un equipo nuevo (repositorio, ramas, pipelines, qué publicar y qué cambia en el Shell) usa la [guía para embeber un portal](guia-embeber-portal.md). Este documento detalla el contrato.

## Registrar el despliegue

Para comprobar el montaje basta con [ejecutar el Shell con el puerto del MF](inicio-datos.md#probar-un-mf-sin-bff-ni-login).

Para incorporarlo al menú, registra la aplicación en el catálogo o subcatálogo mediante Administración, con su `rolAcceso` (`CNT_<COD>.R`). También se puede usar `POST /api/administracion/CrearMicrofrontend` con `CNT_ADM.A`. El Shell consulta `GET <apiBaseUrl>/shell/ObtenerMenuAutorizado`. El siguiente ejemplo muestra un nodo de la respuesta del BFF.

```json
{
  "id": "gestion-ejemplo",
  "tipo": "catalogo",
  "etiqueta": "Gestión",
  "descripcion": "Aplicaciones de gestión.",
  "icono": "blocks",
  "activo": true,
  "hijos": [
    {
      "id": "ejemplo",
      "tipo": "microfrontend",
      "etiqueta": "Ejemplo",
      "descripcion": "Aplicación de ejemplo.",
      "icono": "file",
      "activo": true,
      "url": "/mf/ejemplo/remoteEntry.json"
    }
  ]
}
```

Todos los nodos necesitan `activo`; un antecesor inactivo deshabilita a sus descendientes aunque estos tengan `activo: true`. Los IDs son únicos en todo el árbol y utilizan minúsculas, números y guiones, empezando por una letra. Un MF registrado como `ejemplo` se aloja en `/aplicaciones/ejemplo`.

`url` apunta al manifiesto generado por Native Federation. En local Administración usa `http://127.0.0.1:4313/remoteEntry.json`. Para un entorno publicado se prevé servir `/mf/<id>/remoteEntry.json` y sus módulos desde el host del Shell. Comprueba que las solicitudes de módulos devuelven JavaScript y que las rutas del servidor de la SPA no devuelven HTML en lugar del manifiesto.

El ID del catálogo determina la ruta y puede diferir del `name` publicado por el MF. El cargador inicializa la URL y consulta el nombre registrado para su directorio en `runtime.adapters.remoteInfoRepo.getAll()`, sin descargar de nuevo el manifiesto. Esta integración utiliza los metadatos tipados de Native Federation 22.2.5 y del orchestrator 4.10.2 fijado en el lock; revisa esa API al actualizar el runtime.

El catálogo se consulta al entrar al portal, al regresar de un MF a Inicio y al reintentar una consulta fallida. El anfitrión usa el catálogo en memoria para activar un MF. No hace falta publicar el Shell para cambiar sus registros. `activo` controla disponibilidad. El BFF filtra el catálogo por el `rolAcceso` del usuario, y cada API vuelve a autorizar con los roles de su token canjeado.

## Exportar el contrato

Configura el remoto para exponer su archivo de entrada con la clave `./montar`, valor de `MODULO_EXPUESTO`. Desde ese archivo exporta `montar` con su nombre; `menu` es opcional. El Shell no adapta un export por defecto ni crea el montaje a partir de componentes internos del MF.

Este ejemplo utiliza DOM para mostrar el contrato sin depender del arranque de un framework:

```ts
import type {
  ContextoShell,
  MenuMicrofrontend,
  ModuloMicrofrontend,
  Montaje,
} from '@inter/mf-contrato';

export const menu: MenuMicrofrontend = [
  { etiqueta: 'Resumen', ruta: '' },
  {
    id: 'gestion',
    etiqueta: 'Gestión',
    opciones: [{ etiqueta: 'Solicitudes', ruta: 'solicitudes' }],
  },
];

/** Crea una instancia aislada dentro del nodo entregado por el Shell. */
export const montar: ModuloMicrofrontend['montar'] = async (
  elemento,
  contextoInicial,
  servicios,
): Promise<Montaje> => {
  const documento = elemento.ownerDocument;
  const raiz = documento.createElement('section');
  const titulo = documento.createElement('h1');
  const resumen = documento.createElement('p');
  const boton = documento.createElement('button');
  const eventos = new AbortController();
  let contexto = contextoInicial;
  let desmontado = false;

  titulo.textContent = 'Aplicación de ejemplo';
  boton.type = 'button';
  boton.textContent = 'Ver solicitudes';
  boton.addEventListener(
    'click',
    () => {
      void servicios.navegacion?.navegar('solicitudes');
    },
    { signal: eventos.signal },
  );
  raiz.append(titulo, resumen, boton);
  elemento.appendChild(raiz);

  const pintar = (): void => {
    resumen.textContent = `${contexto.rutaActual} · ${contexto.tema}`;
  };
  pintar();

  return {
    /** Actualiza la instancia existente; esta operación es síncrona. */
    actualizar(nuevoContexto: ContextoShell): undefined {
      if (!desmontado) {
        contexto = nuevoContexto;
        pintar();
      }
    },
    /** Libera los recursos de esta instancia, incluso ante llamadas repetidas. */
    desmontar(): void {
      if (desmontado) return;
      desmontado = true;
      eventos.abort();
      raiz.remove();
    },
  };
};
```

En un MF Angular, el adaptador de montaje crea su aplicación o vista dentro de `elemento`, conserva su referencia y la destruye en `desmontar`. Los listeners, suscripciones, timers y solicitudes cancelables pertenecen a la instancia y deben liberarse con ella. Si `montar` falla antes de devolver `Montaje`, debe limpiar los recursos que ya haya creado.

`montar` devuelve una promesa que resuelve cuando la instancia está lista. `actualizar` devuelve `undefined` de forma síncrona; una función `async` no cumple esa condición. `desmontar` puede ser síncrono o devolver una promesa.

El Shell entrega un primer contexto a `montar` y vuelve a entregar el más reciente al completar el montaje. Los servicios que producen efectos se habilitan después de validar ese montaje y su primera actualización. No dependas de navegar, abrir un modal o iniciar una operación global durante `montar` o la primera `actualizar`; úsalo para preparar la instancia y atender luego sus interacciones.

## Contexto y navegación

| Campo        | Significado                                                                                                              |
| ------------ | ------------------------------------------------------------------------------------------------------------------------ |
| `mf.id`      | ID del catálogo para esta aplicación.                                                                                    |
| `rutaBase`   | Prefijo del portal, por ejemplo `/aplicaciones/ejemplo`.                                                                 |
| `rutaActual` | URL interna del portal con consulta y fragmento, por ejemplo `/aplicaciones/ejemplo/solicitudes?estado=abierto#detalle`. |
| `tema`       | Valor de `TemaShell`: `light` o `dark`.                                                                                  |

El contexto es de solo lectura. El MF interpreta la parte de `rutaActual` que queda bajo `rutaBase`, incluida una URL profunda inicial. Al cambiar la ruta dentro del mismo MF o el tema, se llama a `actualizar`; no se vuelve a ejecutar `montar`. Al salir y regresar, se crea otra instancia.

Usa `servicios.navegacion?.navegar('solicitudes?estado=abierto#detalle')` para solicitar navegación interna y conservar el historial del portal. La cadena vacía representa la raíz del MF. El Shell valida y confina el destino a su prefijo. No envíes URLs externas o rutas absolutas, y consulta `EstadoNavegacion` para decidir cómo tratar un resultado cancelado, inválido o fallido.

La configuración del servidor del portal debe devolver su documento de entrada para las rutas del router, incluidas las URLs profundas. Los recursos de manifiesto y módulos deben seguir sirviéndose como JSON y JavaScript, respectivamente.

## Menú del MF

`menu` describe pantallas visibles de la aplicación activa. Un enlace utiliza `etiqueta`, `ruta` e `icono` opcional; un grupo utiliza `id`, `etiqueta`, `opciones` no vacías e `icono` opcional. Un grupo no es un enlace. Omitir el menú o exportar `[]` es válido.

Las rutas del menú son relativas al MF. Los enlaces convencionales y los padres tienen rutas estáticas, con segmentos de minúsculas, números y guiones según el esquema del contrato; `''` representa la raíz. La consulta y el fragmento se usan en la API de navegación cuando hacen falta, sin incorporarlos al menú visible. No repitas destinos ni IDs de grupo. Los iconos se resuelven mediante `@inter/iconos-conecta`, que admite nombres de Lucide y alias del catálogo.

El Shell valida el esquema del contrato y los destinos antes de montar la aplicación. Incorpora el menú bajo su entrada y lo retira al revocar la activación. No agregues campos como `activo` al menú del MF sin cambiar primero el contrato acordado. La disponibilidad de aplicaciones y grupos del Shell se configura en la API.

El catálogo del sidebar muestra un nivel a la vez. Si la aplicación tiene una sola pantalla, puede omitir `menu` o exportar `[]`. El Shell mantiene seleccionado el acceso del catálogo. También lo hace si el MF ya publica un único enlace con `ruta: ''` sin hijos visibles. Por ejemplo, al abrir «Administración» desde «Configuración», el contenido se carga directamente y las demás aplicaciones del catálogo siguen disponibles.

Un destino distinto de la raíz, un grupo o varias opciones abren el menú interno. Cada grupo se despliega debajo de su nombre sin cambiar la URL ni el MF montado. Varios grupos pueden quedar abiertos a la vez. «Volver» regresa al catálogo. Volver a elegir el MF recupera su página, consulta y fragmento.

Mientras carga o si falla el montaje, el sidebar conserva el nivel explorado. Una URL directa recupera los catálogos superiores y, tras el montaje, el nivel de la página solicitada. El Shell gestiona ese recorrido. Inicio en el sidebar restablece ambos recorridos y «Volver al inicio» en el contenido solo cambia la página central.

### Menú con rutas parametrizadas

El MF declara el árbol una sola vez en `./montar`. Un enlace con `ruta` y `opciones` abre su listado. Cada hijo define una pantalla del registro.

```typescript
import type { MenuMicrofrontend } from '@inter/mf-contrato';

export const menu: MenuMicrofrontend = [
  {
    etiqueta: 'Proyectos',
    ruta: 'proyectos',
    opciones: [
      { etiqueta: 'Información', ruta: 'informacion/:proyectoId' },
      { etiqueta: 'Planeación', ruta: 'planeacion/:proyectoId' },
      { etiqueta: 'Documentos', ruta: 'documentos/:proyectoId' },
    ],
  },
  { etiqueta: 'Reportes', ruta: 'reportes' },
];
```

Cuando alguien selecciona un proyecto, el MF solicita `servicios.navegacion?.navegar('informacion/123')`. El sidebar despliega Información, Planeación y Documentos debajo de **Proyectos** y mantiene Reportes a la vista. El enlace de Planeación apunta a `planeacion/123`.

El nombre **Proyectos** vuelve al listado. La flecha aparece al entrar en un registro y permite plegar o desplegar sus opciones sin navegar. Un punto en el padre indica que contiene la pantalla activa, incluso cuando los hijos están ocultos. Al cambiar de registro o pantalla, el acordeón muestra la nueva selección. Los grupos convencionales y el catálogo conservan su navegación por niveles.

- Usa parámetros de segmento completo como `:id` o `:proyectoId`. Solo se permiten en los hijos de un enlace. El nombre comienza por una letra ASCII y puede incluir letras, dígitos y guiones bajos.
- Cada hijo tiene una ruta y comparte con sus hermanos el mismo conjunto de parámetros, sin repetir nombres. El orden puede variar. También se admiten hermanos con rutas totalmente estáticas.
- Evita patrones que coincidan con el mismo destino a igual profundidad, por ejemplo `informacion/:id` e `informacion/nuevo`. Ante opciones ambiguas o incompletas, el Shell conserva el catálogo y presenta el error antes del montaje.
- La URL reconstruye el nivel al recargar y al navegar por el historial. El Shell ignora la consulta y el fragmento al armar enlaces. Las subrutas más profundas conservan la selección más específica.
- El MF valida los permisos y la existencia del registro. El contexto del menú representa la ruta y no consulta datos de negocio.

Las cards del catálogo central actualizan la selección visual del aside sin expandirlo: gobierno seleccionado y, al entrar a un frente, selección y punto en la rama visible correspondiente. Esa identificación pertenece al Shell; el MF sigue aportando únicamente su propio menú y no necesita publicar metadatos para los gobiernos o frentes.

## Capacidades del portal

Todas las propiedades de `ServiciosShell` son opcionales en el contrato. Comprueba su presencia y decide el comportamiento de la aplicación cuando una capacidad no está disponible.

| Capacidad                 | Uso y regla                                                                                                                                                            |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `modales.mostrar`         | Envía texto plano y el `TipoModal`. Una confirmación devuelve confirmado/cancelado; un modal informativo devuelve cerrado. El Shell presenta la UI y mantiene la cola. |
| `carga.ejecutar`          | Recibe el callback asíncrono, conserva su resultado o error y muestra el indicador global durante su ejecución. El MF mantiene su propio estado de negocio.            |
| `navegacion.navegar`      | Solicita un destino relativo; devuelve el resultado del router expresado con el contrato.                                                                              |
| `tema.cambiar`            | Solicita un `TemaShell` válido. La actualización vuelve por el contexto y por los tokens del documento.                                                                |
| `notificaciones.publicar` | Publica un evento `NotificacionShell` desde la activación vigente para incorporarlo a la bandeja.                                                                      |
| `notificaciones.abrir`    | Solicita abrir la bandeja disponible del portal.                                                                                                                       |

Los servicios quedan vinculados a la identidad de esta activación. No los guardes en un singleton que sobreviva al montaje ni intentes reutilizarlos después de `desmontar`. Las llamadas tardías dejan de producir efectos. Al salir, se resuelven sus modales pendientes y se retiran sus referencias de carga; eso no cancela las promesas ni las solicitudes de red que ya inició el MF.

`carga.ejecutar` presenta el spinner global en un panel modal centrado que bloquea el portal y conserva el foco. Escape y el fondo no cancelan la operación. Si el callback necesita una confirmación mediante `modales.mostrar`, el Shell da prioridad a ese diálogo y oculta temporalmente el spinner, manteniendo sus referencias. Después de responder, el indicador vuelve a mostrarse si la operación continúa. El MF utiliza estas capacidades del contrato y no monta otro overlay global.

### Notificaciones y sesión

`NotificacionShell` conserva `id`, `titulo`, `texto`, `nivel` y una `rutaInterna` opcional. Mantén un ID estable al reenviar el mismo evento. El Shell fija el MF de origen, valida el evento, deduplica por MF más ID y conserva el payload del contrato dentro de su registro, sin un mapper adicional. La selección de un registro navega al MF de origen mediante su ruta relativa validada.

La presentación del portal es un desplegable junto a la campana, con un único listado sin filtros y una región accesible. Calcula el conteo sin leer y representa cada nivel con su icono y color semántico; no añade fechas ni información ajena al evento. No captura el foco ni bloquea la interacción o el desplazamiento del documento. Se cierra con la campana, un clic fuera o Escape, al abrir el perfil o la navegación móvil y al elegir un destino. Cede la vista ante un modal o una carga global. La carga no espera a que la bandeja se cierre. El MF conserva su acceso mediante el contrato y no controla la colocación del desplegable.

En esta versión, la campana está activa y el MF recibe `servicios.notificaciones` para publicar sus eventos y solicitar la apertura. El Shell dispone de un receptor de eventos en memoria y entrega esa capacidad directamente, sin una señal de disponibilidad constante ni dependencia de un canal de backend. El MF debe seguir comprobando la propiedad opcional para conservar la compatibilidad con otros consumidores del contrato.

Los registros recibidos y su lectura se conservan en memoria durante la página, incluso después de desmontar al MF de origen. El canal global de backend, la persistencia, la reconexión y la lectura sincronizada quedan para una integración posterior. Este flujo recoge las publicaciones de los MF activos; todavía no garantiza eventos de una aplicación que no esté montada ni conservación después de recargar.

## Cierre de sesión desde un MF

La barra del Shell presenta el perfil del BFF. El MF Login navega a `/datos/auth/login` y el Shell controla el acceso con la sesión y el catálogo autorizado.

Si la API del MF responde con `403` y el código `SESION_IDP_NO_PERMITIDO`, el MF indica que se necesita una cuenta corporativa para entrar a DATOS. El mensaje procede del propio MF. Se evita repetir la petición o abrir el Login con la misma sesión.

- Cuando el Shell entrega `servicios.sesion`, el MF ofrece **Cerrar sesión**. Al pulsar el botón, llama a `servicios.sesion?.cerrar()`.
- Si el Shell omite esa capacidad, el MF indica que la persona puede cerrar la sesión desde su perfil en la barra superior.

El Shell acepta la solicitud solo mientras el MF esté activo. Gestiona el formulario de salida a `POST /datos/auth/salir` y descarta los envíos por doble clic. El perfil, los tokens y los permisos permanecen fuera del contrato.

## Sesión y llamadas a la API

El Shell consulta sesión y catálogo. Cada aplicación se ocupa de autorizar sus operaciones en su propia API. El contexto de montaje no contiene credenciales ni habilita permisos de escritura.

| Contexto                    | Comportamiento                                                                                                                     |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Administración local        | El MF usa `https://localhost:7298/api/administracion`. El MS debe permitir el origen del Shell.                                    |
| Administración publicada    | Confirma la ruta pública en Kong hacia el MS. La base del MF se configura por separado de la del BFF.                              |
| Aplicaciones con API propia | Acuerda con el gateway la ruta del mismo origen, la audiencia, los permisos y los requisitos de las escrituras antes de desplegar. |
| Escrituras del menú         | Incluye `X-Requested-With: XMLHttpRequest` en las operaciones que cambian datos de Administración.                                 |
| Sesión vencida              | Ante un `401`, permite recargar el portal para que el Shell verifique la sesión. Evita repetir escrituras automáticamente.         |
| Acceso denegado             | Ante `403` con `ACCESO_NO_PERMITIDO`, informa de la falta de permisos y conserva la sesión.                                        |

Consulta el [canje por sitio](arquitectura.md#llamada-a-una-api-canje-por-sitio) y la [guía de incorporación](guia-embeber-portal.md) para separar el alta en el menú de la configuración del gateway.

## Estilos en el MF

El Shell utiliza archivos `.css` y carga una sola vez los tokens CAOS, la tipografía Prospero, los roles DATOS, la base global `src/styles.css`, los estados compartidos de `src/styles/acciones.css` y `src/styles/scrollbar.css`. En un MF montado en el mismo documento se heredan las custom properties y la familia tipográfica. No importes de nuevo las hojas globales ni declares otra vez sus `@font-face`.

Las zonas con `overflow: auto` o `scroll` reciben el estilo de barras y la visibilidad automática del Shell, también si se agregan después del montaje. El MF conserva el control de qué regiones se desplazan, sin importar la directiva del Shell ni duplicar su temporizador de 1500 ms. La actividad con puntero, rueda, tacto y teclado reactiva la barra; ocultarla no modifica el tamaño, la posición o el desplazamiento del contenido. Esta integración cubre el DOM compartido; las regiones dentro de iframe o Shadow DOM necesitan su propia base visual.

Consume los tokens desde los estilos locales de tus componentes:

```css
:host {
  display: grid;
  min-inline-size: 0;
  color: var(--conecta-text-primary);
  font-family: inherit;
}

.panel {
  padding: var(--caos-space-general-lg);
  background: var(--conecta-surface-card);
  border-radius: var(--conecta-radius-panel);
}
```

Los valores cambian al modificar `data-caos-theme` y se resuelven también con el viewport CAOS. Evita declarar un tema propio dentro del MF que impida recibir el tema del portal. Si el MF usa Shadow DOM, verifica además su base visual dentro de ese límite: las hojas globales no atraviesan una raíz shadow, aunque las custom properties sí pueden heredarse.

Los roles `--conecta-surface-canvas`, `--conecta-surface-sidebar`, `--conecta-surface-floating`, `--conecta-surface-menu-selected` y `--conecta-border-subtle` referencian sus superficies y bordes CAOS según el tema. `--conecta-brand-filter` adapta la marca existente sin alterar el SVG. Consume el rol que corresponda a cada superficie, conservando los tokens y la tipografía suministrados.

Los estilos locales siguen la convención CSS. Si necesitas media queries, utiliza umbrales nativos alineados con CAOS (`768px` para tablet y `1024px` para escritorio); las custom properties no se sustituyen dentro de su condición. No hay un archivo de preprocesador de breakpoints que el MF deba importar.

Para ejecución independiente del MF se debe acordar cómo distribuir y versionar la misma base de tokens, tipografía y fuentes. Todavía no se ha publicado un paquete o un endpoint de estilos para ese uso. Las fuentes originales están en `public/fonts/prospero` del Shell y la tipografía actual las referencia desde `/fonts/prospero/`.

El MF accede a los modales, la carga y la bandeja mediante el contrato. No importa componentes de `src/app/shared` del repositorio del Shell. Si varios repositorios necesitan componentes visuales propios adicionales, su distribución requiere un acuerdo de paquete separado.

El área principal y el host del MF se distribuyen con grid, incluido el nodo `.mf-montaje` que entrega el Shell. Mantén esa distribución en la raíz visual cuando una pantalla deba ocupar toda el área disponible. Un estado de contenido se centra en esa celda y limita únicamente el texto a 36 rem; la variante compacta de un desplegable utiliza su altura natural. La altura se toma del contenedor del portal, sin agregar otra altura de viewport dentro del MF.

El Shell concentra vacío, error, primer uso y sin resultados en un solo componente, con acción primaria o de contorno y modo compacto. Su [API visual interna](arquitectura.md#estados-de-contenido) documenta esa composición; no agrega otra capacidad al contrato ni una dependencia entre los repositorios.

## Validación de una integración

En local, `urlLoginMf` usa `http://127.0.0.1:4312/remoteEntry.json`. Con `npm start` las URL de las aplicaciones provienen del BFF. Si una entrada usa `/mf/...`, verifica que el host local sirve esa ruta o configura la URL del remoto en Administración. Con `npm run start:mf -- 4313` se usa el manifiesto de Administración directamente. Consulta la [integración de referencia](gestion-de-procesos.md).

- Comprueba el registro entregado por el BFF, el estado activo heredado y la URL real del manifiesto.
- Comprueba el export `./montar`, la promesa de montaje, la actualización síncrona y la limpieza de recursos.
- Prueba el menú, la navegación interna y una recarga en URL profunda, con consulta y fragmento.
- Cambia de tema sin remontar y sal del MF mientras hay una operación o un montaje pendiente.
- Comprueba teclado, foco, adaptación móvil y la ausencia de registros duplicados de estilos y fuentes.

Los specs del Shell prueban esas fronteras y Playwright utiliza un remoto controlado a través del runtime real. Cada MF debe probar sus adaptadores y flujos de negocio, y verificar también la integración contra su despliegue real. Los comandos están en el [README](../README.md#comandos-del-proyecto).
