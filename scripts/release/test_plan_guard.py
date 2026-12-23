"""Planes sintéticos. Prueba el ejecutable del CD sin credenciales ni llamadas de red."""
from copy import deepcopy
import json
import os
from pathlib import Path
import subprocess
import sys
import unittest

GUARD = Path(__file__).with_name('plan-guard.py')
DEV = 'refs/heads/Desarrollo'


def plan(crear=True):
    politica = {
        'name': 'conecta-portal-datos-shell-gestion-de-procesos-api',
        'headers_config': [{'header_behavior': 'whitelist', 'headers': [{'items': [
            'Accept', 'Accept-Language', 'Content-Type', 'If-Match', 'If-None-Match',
            'Idempotency-Key', 'X-Correlation-ID', 'X-Document-Import-Contract', 'X-Document-Import-Trial',
        ]}]}],
        'cookies_config': [{'cookie_behavior': 'none', 'cookies': []}],
        'query_strings_config': [{'query_string_behavior': 'all', 'query_strings': []}],
    }
    if not crear:
        politica['id'] = 'id-procesos'
    rutas = [
        {'path_pattern': ruta, 'target_origin_id': 'portal', 'viewer_protocol_policy': 'https-only',
         'allowed_methods': ['GET', 'POST', 'PUT'], 'cache_policy_id': '4135ea2d-6df8-44a3-9df3-4b5a84be39ad'}
        for ruta in ('/api/gestion-de-procesos', '/api/gestion-de-procesos/*')
    ]
    canje = {
        'path_pattern': '/datos/api/*', 'target_origin_id': 'kong',
        'viewer_protocol_policy': 'https-only', 'cache_policy_id': '4135ea2d-6df8-44a3-9df3-4b5a84be39ad',
        'origin_request_policy_id': 'b689b0a8-53d0-40ab-baf2-68738e2966ac',
        'allowed_methods': ['DELETE', 'GET', 'HEAD', 'OPTIONS', 'PATCH', 'POST', 'PUT'],
        'function_association': [], 'lambda_function_association': [],
    }
    kong = {
        'origin_id': 'kong', 'domain_name': 'konge-dev.interrapidisimo.co',
        'custom_origin_config': [{'origin_protocol_policy': 'https-only', 'https_port': 443}],
        'custom_header': [{'name': 'x-conecta-entrada', 'value': 'shell'}],
    }
    otra = {'path_pattern': '/api/v1/datos/*', 'origin_request_policy_id': 'anterior'}
    antes = [dict(r, origin_request_policy_id='anterior' if crear else 'id-procesos') for r in rutas]
    despues = rutas if crear else [dict(r) for r in antes]
    return {'resource_changes': [
        {'address': 'aws_cloudfront_origin_request_policy.gestion_de_procesos', 'change': {
            'actions': ['create' if crear else 'no-op'], 'before': None if crear else dict(politica),
            'after': politica, 'after_unknown': {'id': True} if crear else {},
        }},
        {'address': 'aws_cloudfront_distribution.shell', 'change': {
            'actions': ['update'],
            'before': {'id': 'DISTRIBUCION_DATOS_PRUEBA', 'ordered_cache_behavior': [*antes, otra, deepcopy(canje)], 'origin': [deepcopy(kong)]},
            'after': {'id': 'DISTRIBUCION_DATOS_PRUEBA', 'ordered_cache_behavior': [*despues, dict(otra), canje], 'origin': [kong]},
            'after_unknown': {'ordered_cache_behavior': [{'origin_request_policy_id': True}] * 2 + [{}, {}]} if crear else {},
        }},
        {'address': 'aws_cloudfront_response_headers_policy.shell', 'change': {'actions': ['update']}},
    ]}


class Control(unittest.TestCase):
    def probar(self, datos, aceptar=False, rama=DEV):
        p = subprocess.run([sys.executable, '-I', '-B', str(GUARD)], input=json.dumps(datos),
                           text=True, capture_output=True, env={**os.environ, 'SHELL_RAMA': rama, 'SHELL_DISTRIBUTION_ID': 'DISTRIBUCION_DATOS_PRUEBA'})
        self.assertEqual(p.returncode, 0 if aceptar else 1, p.stderr)
        self.assertIn('PLAN_CHECK_OK' if aceptar else 'PLAN_CHECK_FAILED', p.stdout + p.stderr)
        self.assertNotIn('dato-privado', p.stderr + p.stdout)

    def test_datos_sin_politica_de_procesos_exige_su_distribucion_y_su_ruta(self):
        datos = plan(False)
        datos['resource_changes'].pop(0)
        cambio = datos['resource_changes'][0]['change']
        for fase in ('before', 'after'):
            cambio[fase]['ordered_cache_behavior'] = cambio[fase]['ordered_cache_behavior'][-1:]
        self.probar(datos, True)
        cambio['after']['id'] = 'OTRA'
        self.probar(datos)
        cambio['after']['id'] = cambio['before']['id']
        cambio['after']['ordered_cache_behavior'][0]['path_pattern'] = '/conecta/api/*'
        self.probar(datos)

    def test_adopcion_y_release_siguiente(self):
        self.probar(plan(), True)
        self.probar(plan(False), True)
        datos = plan(False)
        datos['resource_changes'][0]['change']['actions'] = ['update']
        self.probar(datos, True)
        for r in datos['resource_changes']:
            r['change']['actions'] = ['no-op']
        self.probar(datos, True)

    def test_un_release_posterior_puede_registrar_otro_remoto_independiente(self):
        for crear in (True, False):
            datos = plan(crear)
            cambio = datos['resource_changes'][1]['change']
            cambio['after']['ordered_cache_behavior'].append({
                'path_pattern': '/mf/ejemplo/*', 'target_origin_id': 'ejemplo', 'origin_request_policy_id': None,
            })
            if crear:
                cambio['after_unknown']['ordered_cache_behavior'].append({})
            self.probar(datos, not crear)

    def test_incorporar_canje_sin_cambiar_la_politica_anterior(self):
        datos = plan(False)
        cambio = datos['resource_changes'][1]['change']
        cambio['before']['ordered_cache_behavior'].pop()
        for fase in ('before', 'after'):
            cambio[fase]['web_acl_id'] = 'waf-shell'
            cambio[fase]['origin'].append({'origin_id': 'shell', 'origin_path': '/releases/' + fase})
        self.probar(datos, True)
        cambio['after']['ordered_cache_behavior'].pop()
        self.probar(datos)

    def test_primer_canje_preserva_el_resto_de_la_distribucion(self):
        for campo in ('web_acl_id', 'origin', 'ordered_cache_behavior'):
            with self.subTest(campo=campo):
                datos = plan(False)
                cambio = datos['resource_changes'][1]['change']
                cambio['before']['ordered_cache_behavior'].pop()
                for fase in ('before', 'after'):
                    cambio[fase]['web_acl_id'] = 'waf-shell'
                despues = cambio['after']
                if campo == 'web_acl_id':
                    despues[campo] = 'otra'
                elif campo == 'origin':
                    despues[campo].append({'origin_id': 'otro'})
                else:
                    despues[campo][2]['target_origin_id'] = 'otro'
                self.probar(datos)

    def test_reconstruccion_del_conjunto_de_origenes_en_el_primer_canje(self):
        datos = plan(False)
        cambio = datos['resource_changes'][1]['change']
        cambio['before']['ordered_cache_behavior'].pop()
        for fase in ('before', 'after'):
            cambio[fase]['web_acl_id'] = 'waf-shell'
            kong = cambio[fase]['origin'][0]
            kong['origin_access_control_id'] = '' if fase == 'before' else None
            kong['custom_origin_config'][0]['ip_address_type'] = '' if fase == 'before' else None
        cambio['before']['origin'].append({
            'origin_id': 'shell', 'origin_path': '/releases/previo', 'response_completion_timeout': 0,
            'origin_access_control_id': 'oac-shell',
        })
        cambio['after']['origin'].insert(0, {
            'origin_id': 'shell', 'origin_path': '/releases/nuevo', 'origin_access_control_id': 'oac-shell',
        })
        cambio['after_unknown'] = {
            'origin': [{'response_completion_timeout': True}, {'custom_origin_config': [{}]}],
            'ordered_cache_behavior': [{}, {}, {}, {'grpc_config': True}],
        }
        self.probar(datos, True)
        for fase, indice, campo, valor in (
            ('before', 1, 'response_completion_timeout', 60), ('after', 0, 'origin_access_control_id', ''),
            ('before', 0, 'origin_access_control_id', 'oac-privado'), ('after', 1, 'origin_access_control_id', 'otro'),
            ('after', 0, 'origin_path', '/otra/ruta'), ('after', 0, 'origin_id', 'kong'),
            ('after', 1, 'response_completion_timeout', 0), ('after_unknown', 1, 'domain_name', True),
            ('after_unknown', 1, 'origin_access_control_id', True), ('after_unknown', 0, 'origin_path', True),
        ):
            with self.subTest(fase=fase, campo=campo):
                copia = deepcopy(datos)
                copia['resource_changes'][1]['change'][fase]['origin'][indice][campo] = valor
                self.probar(copia)
        for fase, indice in (('before', 0), ('after', 1), ('after_unknown', 1)):
            copia = deepcopy(datos)
            config = copia['resource_changes'][1]['change'][fase]['origin'][indice]['custom_origin_config'][0]
            config['ip_address_type'] = True if fase == 'after_unknown' else 'ipv6'
            self.probar(copia)
        cambio['after_unknown']['ordered_cache_behavior'][2]['grpc_config'] = True
        self.probar(datos)

    def test_canje_no_se_puede_quitar_duplicar_ni_reescribir(self):
        for k, v in [('target_origin_id', 'portal'), ('path_pattern', '/gestion-de-procesos/*'),
                     ('origin_request_policy_id', 'id-procesos'), ('origin_request_policy_id', 'otra'),
                     ('cache_policy_id', 'otra'), ('viewer_protocol_policy', 'allow-all'),
                     ('allowed_methods', ['GET']), ('function_association', [{'arn': 'otra'}]),
                     ('lambda_function_association', [{'arn': 'otra'}])]:
            with self.subTest(campo=k):
                datos = plan(False)
                datos['resource_changes'][1]['change']['after']['ordered_cache_behavior'][-1][k] = v
                self.probar(datos)
        datos = plan(False)
        rutas = datos['resource_changes'][1]['change']['after']['ordered_cache_behavior']
        rutas.append(dict(rutas[-1]))
        self.probar(datos)
        datos = plan(False)
        datos['resource_changes'][1]['change']['after_unknown']['ordered_cache_behavior'] = [
            {}, {}, {}, {'function_association': True}]
        self.probar(datos)

    def test_origen_del_canje_debe_ser_el_kong_dev_del_shell(self):
        for k, v in [('custom_header', []), ('domain_name', 'otro.invalid'), ('origin_path', '/api'),
                     ('custom_header', [{'name': 'X-Conecta-Entrada', 'value': 'dato-privado'}]),
                     ('custom_origin_config', [{'origin_protocol_policy': 'http-only', 'https_port': 443}])]:
            with self.subTest(campo=k):
                datos = plan(False)
                datos['resource_changes'][1]['change']['after']['origin'][0][k] = v
                self.probar(datos)

    def test_solo_desarrollo(self):
        for rama in ('refs/heads/QA', 'refs/heads/Produccion', 'refs/heads/main', ''):
            self.probar(plan(), rama=rama)
            self.probar({'resource_changes': plan()['resource_changes'][1:]}, True, rama)

    def test_contrato_exacto(self):
        for cabecera in ('Origin', 'Cookie', 'Authorization', 'Host', 'dato-privado', 'Accept'):
            datos = plan()
            datos['resource_changes'][0]['change']['after']['headers_config'][0]['headers'][0]['items'].append(cabecera)
            self.probar(datos)
        datos = plan()
        datos['resource_changes'][0]['change']['after']['headers_config'][0]['headers'][0]['items'].remove('Idempotency-Key')
        self.probar(datos)
        for clave, valor in [('name', 'otra'), ('headers_config', [{'header_behavior': 'allViewer'}]),
                             ('cookies_config', [{'cookie_behavior': 'all'}]), ('query_strings_config', [])]:
            datos = plan()
            datos['resource_changes'][0]['change']['after'][clave] = valor
            self.probar(datos)
        datos = plan()
        datos['resource_changes'][0]['change']['after_unknown']['headers_config'] = [{'headers': True}]
        self.probar(datos)

    def test_rutas_y_destino(self):
        for i, campo, valor in [(0, 'path_pattern', '/api/*'), (1, 'target_origin_id', 'otro'),
                                (1, 'cache_policy_id', 'otra'), (1, 'origin_request_policy_id', 'anterior'),
                                (2, 'origin_request_policy_id', 'id-procesos'), (0, 'allowed_methods', ['GET'])]:
            datos = plan(False)
            datos['resource_changes'][1]['change']['after']['ordered_cache_behavior'][i][campo] = valor
            self.probar(datos)
        datos = plan()
        datos['resource_changes'][1]['change']['after_unknown']['ordered_cache_behavior'][2]['origin_request_policy_id'] = True
        self.probar(datos)
        datos = plan()
        datos['resource_changes'][1]['change']['before']['id'] = 'otra'
        self.probar(datos)

    def test_protecciones_de_infraestructura(self):
        for i in (0, 1, 2):
            for acciones in (['delete'], ['delete', 'create'], ['create', 'delete']):
                datos = plan()
                datos['resource_changes'][i]['change']['actions'] = acciones
                self.probar(datos)
        for nombre in ('aws_wafv2_ip_set.shell', 'aws_sns_topic.alarmas', 'aws_cloudfront_origin_request_policy.portal_api'):
            datos = plan()
            datos['resource_changes'].append({'address': nombre, 'change': {'actions': ['update']}})
            self.probar(datos)
        self.probar({'resource_changes': plan()['resource_changes'][1:]})


def retiro():
    """Plan del retiro de /api/gestion-de-procesos[/*]: la API ya va solo por Kong."""
    datos = plan(False)
    cambio = datos['resource_changes'][1]['change']
    for fase in ('before', 'after'):
        cambio[fase]['web_acl_id'] = 'waf-shell'
        cambio[fase]['origin'].append({'origin_id': 'shell', 'origin_path': '/releases/mismo'})
    cambio['after']['ordered_cache_behavior'] = cambio['after']['ordered_cache_behavior'][2:]
    return datos


class Retiro(unittest.TestCase):
    probar = Control.probar

    def test_retiro_de_las_dos_rutas_anteriores(self):
        self.probar(retiro(), True)
        datos = retiro()
        datos['resource_changes'][1]['change']['after']['origin'][1]['origin_path'] = '/releases/nuevo'
        self.probar(datos, True)

    def test_releases_siguientes_sin_las_rutas_anteriores(self):
        datos = retiro()
        cambio = datos['resource_changes'][1]['change']
        cambio['before']['ordered_cache_behavior'] = deepcopy(cambio['after']['ordered_cache_behavior'])
        self.probar(datos, True)
        for r in datos['resource_changes']:
            r['change']['actions'] = ['no-op']
        self.probar(datos, True)

    def test_retiro_parcial_o_con_otros_cambios(self):
        casos = [
            ('una sola ruta', lambda c: c['after']['ordered_cache_behavior'].insert(0, deepcopy(c['before']['ordered_cache_behavior'][1]))),
            ('otra ruta cambia', lambda c: c['after']['ordered_cache_behavior'][0].update(target_origin_id='otro')),
            ('otra ruta se quita', lambda c: c['after']['ordered_cache_behavior'].pop(0)),
            ('ruta nueva', lambda c: c['after']['ordered_cache_behavior'].append({'path_pattern': '/api/*', 'target_origin_id': 'portal'})),
            ('orden distinto', lambda c: c['after']['ordered_cache_behavior'].reverse()),
            ('canje quitado', lambda c: c['after']['ordered_cache_behavior'].pop()),
            ('ACL distinta', lambda c: c['after'].update(web_acl_id='otra')),
            ('origen nuevo', lambda c: c['after']['origin'].append({'origin_id': 'otro'})),
            ('origen cambiado', lambda c: c['after']['origin'][0].update(domain_name='otro.invalid')),
            ('valor desconocido', lambda c: c.update(after_unknown={'ordered_cache_behavior': [{}, {'target_origin_id': True}]})),
            ('otra distribución', lambda c: c['before'].update(id='otra')),
            ('política en uso', lambda c: c['after']['ordered_cache_behavior'][0].update(origin_request_policy_id='id-procesos')),
        ]
        for nombre, cambiar in casos:
            with self.subTest(caso=nombre):
                datos = retiro()
                cambiar(datos['resource_changes'][1]['change'])
                self.probar(datos)

    def test_la_politica_queda_sin_cambios(self):
        for acciones in (['update'], ['delete'], ['create'], ['delete', 'create']):
            with self.subTest(acciones=acciones):
                datos = retiro()
                datos['resource_changes'][0]['change']['actions'] = acciones
                self.probar(datos)
        datos = retiro()
        datos['resource_changes'][0]['change']['after']['name'] = 'otra'
        self.probar(datos)
        datos = retiro()
        del datos['resource_changes'][0]
        self.probar(datos)

    def test_otros_recursos_siguen_bloqueados(self):
        for nombre in ('aws_wafv2_ip_set.shell', 'aws_cloudfront_function.api_gestion_de_procesos'):
            datos = retiro()
            datos['resource_changes'].append({'address': nombre, 'change': {'actions': ['delete']}})
            self.probar(datos)


if __name__ == '__main__':
    unittest.main()
