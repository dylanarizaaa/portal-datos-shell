import { InjectionToken } from '@angular/core';
import type { RuntimeFederacion } from '../models/runtime-federacion.model';

/** Mantiene la instancia iniciada y permite probar el cargador sin un runtime global. */
export const FEDERACION = new InjectionToken<RuntimeFederacion>('Runtime de Native Federation');
