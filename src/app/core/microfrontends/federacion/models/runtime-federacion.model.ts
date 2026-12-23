import type { NativeFederationResult } from '@angular-architects/native-federation';

/** Metadatos del manifiesto ya registrado y acceso a sus módulos. */
export type AccesoRemotoFederacion = Pick<NativeFederationResult, 'loadRemoteModule'> & {
  adapters: {
    remoteInfoRepo: Pick<NativeFederationResult['adapters']['remoteInfoRepo'], 'getAll'>;
  };
};

/** Frontera mínima del runtime iniciado una sola vez antes de arrancar Angular. */
export type RuntimeFederacion = Pick<NativeFederationResult, 'loadRemoteModule'> & {
  /** La carga consulta el nombre que el runtime registró para el manifiesto. */
  initRemoteEntry: (...argumentos: Parameters<NativeFederationResult['initRemoteEntry']>) => Promise<AccesoRemotoFederacion>;
};
