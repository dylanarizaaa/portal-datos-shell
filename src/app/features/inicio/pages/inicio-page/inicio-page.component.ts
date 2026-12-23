import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  viewChild,
} from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { CatalogoMfService } from '../../../../core/microfrontends/catalogo/services/catalogo-mf.service';
import { TipoEntradaCatalogo } from '../../../../core/microfrontends/catalogo/enums/tipo-entrada-catalogo.enum';
import type { CatalogoMf } from '../../../../core/microfrontends/catalogo/models/catalogo-mf.model';
import { rutaCatalogo, rutaMicrofrontend, tituloPortal } from '../../../../core/navegacion/utils/rutas-shell.util';
import { EstadoContenidoComponent } from '../../../../shared/components/estado-contenido/estado-contenido.component';
import { EstadoContenido } from '../../../../shared/components/estado-contenido/enums/estado-contenido.enum';
import { ICONOS_SHELL } from '../../../../shared/constants/iconos.constants';
import type { EntradaInicio, GrupoAplicacionesInicio } from '../../models/aplicaciones-inicio.model';
import { BienvenidaInicioComponent } from '../../components/bienvenida-inicio/bienvenida-inicio.component';
import { TarjetaInicioComponent } from '../../components/tarjeta-inicio/tarjeta-inicio.component';

/** Permite buscar por palabras sin exigir tildes, mayúsculas ni los separadores de la ruta. */
function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\d]+/gu, ' ')
    .trim();
}

/** Recorre el árbol ya autorizado una sola vez al cambiar el catálogo, nunca por pulsación. */
function proyectarGrupo(
  grupo: CatalogoMf,
  padre?: GrupoAplicacionesInicio['padre'],
  ancestros: readonly string[] = [],
): GrupoAplicacionesInicio {
  const { id, etiqueta, icono, descripcion } = grupo;
  const acceso = { id, etiqueta, icono, descripcion, ruta: rutaCatalogo(id) };
  const camino = [...ancestros, etiqueta];
  const ubicacion = camino.join(' / ');
  const hijos = grupo.hijos.map((nodo): EntradaInicio => {
    if (nodo.tipo === TipoEntradaCatalogo.Catalogo) return proyectarGrupo(nodo, acceso, camino);
    return {
      id: nodo.id,
      etiqueta: nodo.etiqueta,
      icono: nodo.icono,
      descripcion: nodo.descripcion,
      ruta: rutaMicrofrontend(nodo.id),
      ubicacion,
      busqueda: normalizar([nodo.etiqueta, nodo.descripcion, ubicacion].join(' ')),
    };
  });
  const aplicaciones = hijos.flatMap((hijo) => ('aplicaciones' in hijo ? hijo.aplicaciones : [hijo]));
  return { ...acceso, hijos, aplicaciones, padre };
}

/** Resuelve enlaces directos a cualquier nivel sin confundir un MF con un catálogo. */
function buscarGrupo(nodos: readonly EntradaInicio[], id: string): GrupoAplicacionesInicio | undefined {
  for (const nodo of nodos) {
    if (!('hijos' in nodo)) continue;
    if (nodo.id === id) return nodo;
    const encontrado = buscarGrupo(nodo.hijos, id);
    if (encontrado) return encontrado;
  }
  return undefined;
}

/** Presenta el catálogo autorizado, sus espacios y la búsqueda dentro del nivel actual. */
@Component({
  selector: 'app-inicio-page',
  imports: [RouterLink, EstadoContenidoComponent, LucideDynamicIcon, BienvenidaInicioComponent, TarjetaInicioComponent],
  templateUrl: './inicio-page.component.html',
  styleUrl: './inicio-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.aria-busy]': 'catalogo.cargando()',
    '(document:keydown.control.k)': 'enfocarBuscador($event)',
    '(document:keydown.meta.k)': 'enfocarBuscador($event)',
  },
})
export class InicioPageComponent {
  readonly catalogoId = input<string>();
  readonly todas = input<boolean>();
  readonly iconos = ICONOS_SHELL;
  readonly catalogo = inject(CatalogoMfService);
  readonly estados = EstadoContenido;
  private readonly elemento = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly documento = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly estadoVisible = viewChild('estado', { read: EstadoContenidoComponent });
  private readonly buscador = viewChild<ElementRef<HTMLInputElement>>('buscador');

  readonly gobiernos = computed(() => this.catalogo.arbol().map((grupo) => proyectarGrupo(grupo)));
  readonly contexto = computed(() => {
    const id = this.catalogoId();
    return id ? buscarGrupo(this.gobiernos(), id) : undefined;
  });
  readonly aplicaciones = computed(() => this.contexto()?.aplicaciones ?? this.gobiernos().flatMap((g) => g.aplicaciones));
  readonly consulta = linkedSignal({ source: this.catalogoId, computation: () => '' });
  readonly resultados = computed(() => {
    const texto = this.consulta().trim();
    if (!texto) return null;
    const filtro = normalizar(texto);
    if (!filtro) return [];
    const palabras = filtro.split(' ');
    return this.aplicaciones().filter((app) => palabras.every((palabra) => app.busqueda.includes(palabra)));
  });

  /** Los resultados y las actualizaciones del mismo grupo conservan el foco del usuario. */
  private readonly vista = computed(() => {
    if (this.catalogo.cargando() || (!this.catalogo.listo() && !this.catalogo.error())) return null;
    return this.estadoVisible() ?? this.catalogoId() ?? '';
  });

  constructor() {
    const titulo = inject(Title);
    effect(() => {
      let nombre = this.todas() ? 'Todas las aplicaciones' : 'Inicio';
      if (this.catalogoId()) nombre = this.contexto()?.etiqueta ?? (this.catalogo.listo() ? 'Catálogo no disponible' : 'Catálogo');
      titulo.setTitle(tituloPortal(nombre));
    });

    afterRenderEffect(() => {
      if (this.vista() === null) return;
      this.documento.defaultView?.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      this.elemento.nativeElement.querySelector('h1')?.focus({ preventScroll: true });
    });
  }

  /** Enfoca el campo solo cuando el contenido del Shell admite interacción. */
  enfocarBuscador(evento: Event): void {
    const campo = this.buscador()?.nativeElement;
    if (!campo || campo.closest('[inert]')) return;
    evento.preventDefault();
    campo.focus();
    campo.select();
  }

  limpiarBusqueda(): void {
    this.consulta.set('');
    this.buscador()?.nativeElement.focus();
  }

  /** Con un único resultado, Enter equivale a pulsar su tarjeta y pasa por el mismo guard. */
  abrirResultado(evento: Event): void {
    const resultados = this.resultados();
    if (evento instanceof KeyboardEvent && evento.isComposing) return;
    if (resultados?.length === 1) void this.router.navigateByUrl(resultados[0]!.ruta);
  }

  reintentar(): void {
    void this.catalogo.refrescar();
  }

  irAInicio(): void {
    void this.router.navigateByUrl('/');
  }
}
