# Integración de Administración y referencia a Gestión de Procesos

Este recorrido muestra cómo comprobar **Administración del sistema** en DATOS. Gestión de Procesos pertenece a CONECTA. Las referencias a Procesos en los controles de despliegue se explican al final de esta guía.

## Seguir una aplicación desde el catálogo hasta el montaje

| Concepto                 | Ejemplo real de Administración                                                                                                                                                                                       |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Catálogo padre           | Configuración (`configuracion`)                                                                                                                                                                                      |
| Código de aplicación     | `administracion`                                                                                                                                                                                                     |
| Permiso de menú          | `CNT_ADM.R`, también cubierto por `CNT_ADM.A`                                                                                                                                                                        |
| Ruta de navegación       | `/aplicaciones/administracion`                                                                                                                                                                                       |
| Manifiesto local         | http://127.0.0.1:4313/remoteEntry.json                                                                                                                                                                               |
| Ruta de entrega prevista | `/mf/administracion/remoteEntry.json`                                                                                                                                                                                |
| Nombre federado          | `conecta-portal-datos-administracion`                                                                                                                                                                                |
| Módulo                   | `./montar` en [federation.config.mjs de Administración](https://dev.azure.com/interrapidisimo/IA%20-%20Conecta/_git/Angular_Conecta_Portal_Datos_Administracion_MF?path=/federation.config.mjs&version=GBDesarrollo) |
| MS local                 | `https://localhost:7298/api/administracion`                                                                                                                                                                          |

1. En la [integración con el BFF](inicio-datos.md#integración-con-el-bff), Administración gestiona la entrada del MF y su permiso de lectura. El BFF entrega las ramas autorizadas mediante `GET /api/shell/ObtenerMenuAutorizado`.
2. En este ejemplo, Inicio muestra «Configuración». Si Administración es la única aplicación autorizada de esa rama, la tarjeta abre `/aplicaciones/administracion` directamente. Si hay varias, se abre el catálogo y se elige la aplicación por el nombre que entregó el BFF.
3. El cargador obtiene el nombre federado del manifiesto y solicita `./montar`. La ruta pública y el nombre federado cumplen funciones distintas. Consulta el [contrato del MF](integracion-mf.md#exportar-el-contrato).
4. El MF recibe el tema y los servicios del Shell. Para editar catálogos o aplicaciones hace sus propias llamadas a la API. Las operaciones de escritura requieren `CNT_ADM.A`.

## Probar en local

Para probar el montaje, inicia el MF en `4313` y ejecuta `npm run start:mf -- 4313` en el Shell. Abre [Administración dentro del Shell](http://127.0.0.1:4210/aplicaciones/administracion). Para consultar y editar el árbol hace falta el MS de Administración. Para probar permisos de menú, sigue el [arranque integrado](inicio-datos.md#integración-con-el-bff) con `npm start`.

- Comprueba que puedes navegar desde Inicio y por URL directa. Abre el editor, cancela y cambia de tema. Vuelve a Inicio y comprueba el refresco del catálogo.
- En la identidad de desarrollo del BFF conserva `CNT_SES.R` y agrega `CNT_ADM.R`. Reinicia el BFF y verifica la entrada. Retira ambos permisos de Administración (`CNT_ADM.R` y `CNT_ADM.A`) y vuelve a cargar el portal tras reiniciar el BFF.
- Comprueba por separado los permisos para editar en el MS. Su simulación local se configura independientemente. Restaura los perfiles iniciales y consulta el [README del MF](https://dev.azure.com/interrapidisimo/IA%20-%20Conecta/_git/Angular_Conecta_Portal_Datos_Administracion_MF?path=/README.md&version=GBDesarrollo).

## Compatibilidad del plan de Terraform

[plan-guard.py](../scripts/release/plan-guard.py) identifica las rutas antiguas `/api/gestion-de-procesos` y `/api/gestion-de-procesos/*` y la política `aws_cloudfront_origin_request_policy.gestion_de_procesos`. Su comprobación contempla cambios y retiro de configuraciones heredadas. Esto no registra una aplicación en Administración ni exige desplegar el MF de Procesos.

El comportamiento que debe revisarse para las API de DATOS en Desarrollo es `/datos/api/*`. Antes de interpretar un rechazo del plan, consulta las [pruebas del control](../scripts/release/test_plan_guard.py) y el [procedimiento de publicación](despliegue.md). Para incorporar otro producto usa la [guía de integración](guia-embeber-portal.md).
