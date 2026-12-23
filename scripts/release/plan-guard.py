#!/usr/bin/env python3
"""Valida el plan guardado del Shell sin imprimir sus valores ni sus secretos.

Comprueba la distribución de DATOS y su ruta de canje en Kong.
Las rutas anteriores de Procesos, si existen, conservan su validación específica.
"""
from copy import deepcopy
import json
import os
import re
import sys

DISTRIBUCION = 'aws_cloudfront_distribution.shell'
POLITICA = 'aws_cloudfront_origin_request_policy.gestion_de_procesos'
PERMITIDOS = {DISTRIBUCION, 'aws_cloudfront_response_headers_policy.shell'}
RUTAS = {'/api/gestion-de-procesos', '/api/gestion-de-procesos/*'}
CABECERAS = {
    'Accept', 'Accept-Language', 'Content-Type', 'If-Match', 'If-None-Match',
    'Idempotency-Key', 'X-Correlation-ID', 'X-Document-Import-Contract', 'X-Document-Import-Trial',
}
RUTA_CANJE = '/datos/api/*'
VISOR_SIN_HOST = 'b689b0a8-53d0-40ab-baf2-68738e2966ac'
METODOS = {'DELETE', 'GET', 'HEAD', 'OPTIONS', 'PATCH', 'POST', 'PUT'}
SIN_CACHE = '4135ea2d-6df8-44a3-9df3-4b5a84be39ad'


def exigir(condicion):
    if not condicion:
        raise ValueError('contrato del Shell DATOS inválido')


def desconocido(valor):
    if isinstance(valor, list):
        return any(desconocido(x) for x in valor)
    if isinstance(valor, dict):
        return any(desconocido(x) for x in valor.values())
    return valor is True


def comprobar_origenes(distribucion):
    # AWS 6.73 reconstruye el set al cambiar el prefijo S3. Comparar por ID
    # sin perder cabeceras, dominios, protocolos, puertos ni controles de acceso.
    filas = distribucion['before']['origin']
    previos = {o['origin_id']: o for o in filas}
    planes = distribucion['after']['origin']
    pendientes = distribucion.get('after_unknown', {}).get('origin', [])
    exigir(len(previos) == len(filas) == len(planes))
    exigir(not pendientes or len(pendientes) == len(planes))
    for i, fila in enumerate(planes):
        actual = deepcopy(fila)
        nombre = actual['origin_id']
        anterior = previos.pop(nombre)
        pendiente = dict(pendientes[i]) if pendientes else {}
        if nombre == 'shell':
            exigir(re.fullmatch(r'/releases/[a-zA-Z0-9_-]+', actual['origin_path']))
            actual['origin_path'] = anterior['origin_path']
            # El proveedor recalcula solo el tiempo de respuesta predeterminado.
            if pendiente.get('response_completion_timeout') is True:
                exigir(anterior['response_completion_timeout'] == 0 and 'response_completion_timeout' not in actual)
                actual['response_completion_timeout'] = 0
                del pendiente['response_completion_timeout']
        elif anterior.get('custom_origin_config'):
            # Ausencia de OAC y de tipo de IP en orígenes HTTP personalizados.
            # No equiparar valores reales, campos desconocidos ni otras claves.
            if anterior.get('origin_access_control_id') == '' and actual['origin_access_control_id'] is None:
                actual['origin_access_control_id'] = ''
            [base] = anterior['custom_origin_config']
            [config] = actual['custom_origin_config']
            if base.get('ip_address_type') == '' and config['ip_address_type'] is None:
                config['ip_address_type'] = ''
        exigir(not desconocido(pendiente) and actual == anterior)
    exigir(not previos)


def comprobar_canje(distribucion):
    # La política anterior descarta la cookie. Conservar la URL completa,
    # la sesión y la consulta de versión hasta el origen de Kong ya existente.
    despues = distribucion['after']
    rutas = despues['ordered_cache_behavior']
    [indice] = [i for i, r in enumerate(rutas) if r['path_pattern'] == RUTA_CANJE]
    antes = distribucion['before']
    previas = antes['ordered_cache_behavior']
    if not any(r['path_pattern'] == RUTA_CANJE for r in previas):
        # La incorporación se hace sola. El release puede cambiar el prefijo
        # del Shell, pero no alterar su ACL ni otro comportamiento u origen.
        exigir(distribucion['actions'] == ['update'])
        exigir(rutas[:indice] + rutas[indice + 1:] == previas)
        exigir(antes['web_acl_id'] and antes['web_acl_id'] == despues['web_acl_id'])

        comprobar_origenes(distribucion)
        marcadores = distribucion.get('after_unknown', {}).get('ordered_cache_behavior', [])
        exigir(not any(desconocido(m) for i, m in enumerate(marcadores) if i != indice))
    ruta = rutas[indice]
    exigir(ruta['target_origin_id'] == 'kong' and ruta['viewer_protocol_policy'] == 'https-only')
    exigir(ruta['cache_policy_id'] == SIN_CACHE and ruta['origin_request_policy_id'] == VISOR_SIN_HOST)
    exigir(set(ruta['allowed_methods']) == METODOS and len(ruta['allowed_methods']) == len(METODOS))
    exigir(not ruta.get('function_association') and not ruta.get('lambda_function_association'))
    pendientes = distribucion.get('after_unknown', {}).get('ordered_cache_behavior', [])
    if pendientes:
        exigir(len(pendientes) == len(rutas))
        exigir(not any(pendientes[indice].get(k) for k in (
            'path_pattern', 'target_origin_id', 'cache_policy_id', 'origin_request_policy_id',
            'viewer_protocol_policy', 'function_association', 'lambda_function_association',
        )))
    [kong] = [o for o in despues['origin'] if o['origin_id'] == 'kong']
    exigir(kong['domain_name'] == 'konge-dev.interrapidisimo.co' and not kong.get('origin_path'))
    [config] = kong['custom_origin_config']
    exigir(config['origin_protocol_policy'] == 'https-only' and config['https_port'] == 443)
    exigir([h['value'] for h in kong['custom_header'] if h['name'].lower() == 'x-conecta-entrada'] == ['shell'])


def comprobar_procesos(politica, distribucion):
    acciones = politica['actions']
    crear = acciones == ['create']
    exigir(acciones in (['create'], ['update'], ['no-op']))
    datos = politica['after']
    exigir(datos['name'] == 'conecta-portal-datos-shell-gestion-de-procesos-api')
    if crear:
        exigir(not politica.get('before') and politica['after_unknown']['id'] is True)
    else:
        exigir(politica['before']['name'] == datos['name'])
        exigir(datos['id'] and politica['before']['id'] == datos['id'])
    # Ninguna lista de credenciales, cookies o cabeceras puede quedar sin
    # determinar hasta el apply. Los metadatos de AWS sí pueden ser calculados.
    exigir({k for k, v in politica.get('after_unknown', {}).items() if desconocido(v)} <= {'id', 'etag', 'arn'})
    exigir(datos['cookies_config'] == [{'cookie_behavior': 'none', 'cookies': []}])
    exigir(datos['query_strings_config'] == [{'query_string_behavior': 'all', 'query_strings': []}])
    [cabeceras] = datos['headers_config']
    [lista] = cabeceras['headers']
    exigir(cabeceras['header_behavior'] == 'whitelist')
    exigir(set(lista['items']) == CABECERAS and len(lista['items']) == len(CABECERAS))

    antes, despues = distribucion['before'], distribucion['after']
    previas, rutas = antes['ordered_cache_behavior'], despues['ordered_cache_behavior']
    # La incorporación o reparación de esta política no puede arrastrar cambios
    # en otras rutas. En un release normal las demás aplicaciones conservan su
    # flujo de actualización de distribución.
    base = {r['path_pattern']: r for r in previas}
    exigir(len(base) == len(previas) and RUTAS <= base.keys())
    adoptar = acciones != ['no-op'] or any(base[patron].get('origin_request_policy_id') != datos.get('id') for patron in RUTAS)
    if crear:
        exigir(distribucion['actions'] == ['update'])
    if adoptar:
        exigir(list(base) == [r['path_pattern'] for r in rutas])
    pendientes = distribucion.get('after_unknown', {}).get('ordered_cache_behavior', [])
    exigir(not pendientes or len(pendientes) == len(rutas))
    vistas = set()
    for i, ruta in enumerate(rutas):
        patron = ruta['path_pattern']
        original = base.get(patron)
        pendiente = pendientes[i] if pendientes else {}
        if patron not in RUTAS:
            exigir(not pendiente.get('origin_request_policy_id'))
            if adoptar:
                exigir(original == ruta and not desconocido(pendiente))
            if not crear:
                exigir(ruta.get('origin_request_policy_id') != datos['id'])
            continue
        exigir(not desconocido({k: v for k, v in pendiente.items() if k != 'origin_request_policy_id'}))
        exigir(patron not in vistas)
        vistas.add(patron)
        exigir(ruta['target_origin_id'] == 'portal' and ruta['cache_policy_id'] == SIN_CACHE)
        exigir(ruta['viewer_protocol_policy'] == 'https-only')
        exigir({'POST', 'PUT'} <= set(ruta['allowed_methods']))
        exigir({k: v for k, v in original.items() if k != 'origin_request_policy_id'} ==
               {k: v for k, v in ruta.items() if k != 'origin_request_policy_id'})
        if crear:
            exigir(pendiente.get('origin_request_policy_id') is True and not ruta.get('origin_request_policy_id'))
        else:
            exigir(not pendiente.get('origin_request_policy_id') and ruta['origin_request_policy_id'] == datos['id'])
    exigir(vistas == RUTAS)


def comprobar_retiro(politica, distribucion):
    # Retiro de las dos rutas anteriores. Solo desaparecen ellas: el orden y el
    # contenido de las demás rutas, los orígenes y la ACL no cambian, y la
    # política queda sin uso y sin cambios hasta una limpieza aparte.
    exigir(politica['actions'] == ['no-op'])
    datos = politica['after']
    exigir(datos['name'] == 'conecta-portal-datos-shell-gestion-de-procesos-api' and datos['id'])
    antes, despues = distribucion['before'], distribucion['after']
    previas, rutas = antes['ordered_cache_behavior'], despues['ordered_cache_behavior']
    exigir(not any(r['path_pattern'] in RUTAS for r in rutas))
    exigir(all(r.get('origin_request_policy_id') != datos['id'] for r in rutas))
    retiradas = [r['path_pattern'] for r in previas if r['path_pattern'] in RUTAS]
    if retiradas:
        exigir(sorted(retiradas) == sorted(RUTAS))
        exigir(distribucion['actions'] == ['update'])
        exigir([r for r in previas if r['path_pattern'] not in RUTAS] == rutas)
        exigir(antes.get('web_acl_id') == despues.get('web_acl_id'))
        comprobar_origenes(distribucion)
        exigir(not desconocido(distribucion.get('after_unknown', {}).get('ordered_cache_behavior', [])))


def validar(plan):
    cambios = {}
    for recurso in plan['resource_changes']:
        direccion = recurso['address']
        exigir(direccion not in cambios)
        cambios[direccion] = recurso['change']
    desarrollo = os.getenv('SHELL_RAMA') == 'refs/heads/Desarrollo'
    distribucion = cambios[DISTRIBUCION]
    destino = os.environ['SHELL_DISTRIBUTION_ID'].strip()
    exigir(destino and distribucion['before']['id'] == distribucion['after']['id'] == destino)
    if desarrollo:
        # Una instalación nueva de DATOS no publica los aplicativos de Procesos.
        def tiene_rutas(fase):
            return any(r['path_pattern'] in RUTAS for r in distribucion[fase]['ordered_cache_behavior'])

        if tiene_rutas('after'):
            comprobar_procesos(cambios[POLITICA], distribucion)
        elif POLITICA in cambios or tiene_rutas('before'):
            comprobar_retiro(cambios[POLITICA], distribucion)
        comprobar_canje(distribucion)
    aplicables = []
    for direccion, cambio in cambios.items():
        acciones = cambio['actions']
        if acciones in (['no-op'], ['read']):
            continue
        if not (direccion == POLITICA and desarrollo):
            exigir(direccion in PERMITIDOS and acciones == ['update'])
        aplicables.append(direccion)
    return aplicables


if __name__ == '__main__':
    try:
        cambios = validar(json.load(sys.stdin))
    except (ValueError, TypeError, IndexError, KeyError, AttributeError):
        # Identificar el punto del rechazo sin exponer valores del plan.
        traza = sys.exc_info()[2]
        while traza.tb_next and traza.tb_next.tb_frame.f_code.co_name != 'exigir':
            traza = traza.tb_next
        sys.exit(f'PLAN_CHECK_FAILED. Revisar el contrato del Shell en plan-guard.py línea {traza.tb_lineno}.')
    print('PLAN_CHECK_OK cambios=' + (','.join(cambios) if cambios else 'ninguno (el release ya estaba aplicado)'))
