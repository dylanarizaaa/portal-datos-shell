/**
 * @file Configura los paquetes compartidos por Native Federation. El Shell empaqueta el contrato
 * y los iconos Lucide seleccionados para evitar dependencias remotas de sus esquemas y del
 * registro de iconos.
 */
import {
  withNativeFederation,
  fromPackageJson,
} from '@angular-architects/native-federation/config';

export default withNativeFederation({
  name: 'conecta-portal-datos-shell',

  shared: fromPackageJson({
    singleton: true,
    strictVersion: true,
    requiredVersion: 'auto',
    build: 'package',
  }).patch(['@angular/*'], { includeSecondaries: { keepAll: true } }),

  skip: [
    'rxjs/ajax',
    'rxjs/fetch',
    'rxjs/testing',
    'rxjs/webSocket',
    '@inter/mf-contrato',
    '@inter/iconos-conecta',
    '@lucide/angular',
  ],

  features: {
    denseChunking: true,
    denseExternals: true,
    strictImports: false,
  },
});
