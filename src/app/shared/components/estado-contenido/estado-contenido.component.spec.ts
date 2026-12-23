import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { LucideDynamicIcon } from '@lucide/angular';

import { ICONOS_SHELL } from '../../constants/iconos.constants';
import { EstadoContenido } from './enums/estado-contenido.enum';
import { VarianteAccionEstadoContenido } from './enums/variante-accion-estado-contenido.enum';
import { EstadoContenidoComponent } from './estado-contenido.component';

describe('EstadoContenidoComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  for (const caso of [
    {
      estado: EstadoContenido.Vacio,
      titulo: 'No hay información para mostrar',
      descripcion: 'Cuando haya contenido disponible, aparecerá aquí.',
      icono: ICONOS_SHELL.empty,
    },
    {
      estado: EstadoContenido.SinAccesos,
      titulo: 'No tienes aplicaciones asignadas',
      descripcion:
        'Tu sesión en DATOS está activa. Para solicitar acceso a las aplicaciones, comunícate con el administrador de la plataforma.',
      icono: ICONOS_SHELL['shield-user'],
    },
    {
      estado: EstadoContenido.Error,
      titulo: 'No pudimos mostrar la información',
      descripcion: 'Intenta nuevamente o vuelve al inicio.',
      icono: ICONOS_SHELL.error,
    },
    {
      estado: EstadoContenido.PrimerUso,
      titulo: 'Comienza a crear',
      descripcion: 'Crea o agrega tu primer registro para comenzar.',
      icono: ICONOS_SHELL['first-use'],
    },
    {
      estado: EstadoContenido.SinResultados,
      titulo: 'No encontramos resultados',
      descripcion: 'Prueba con otros términos o ajusta los filtros de búsqueda.',
      icono: ICONOS_SHELL['no-results'],
    },
  ]) {
    it(`presenta ${caso.estado} con su mensaje e icono y sin inventar acciones`, async () => {
      await TestBed.configureTestingModule({
        imports: [EstadoContenidoComponent],
      }).compileComponents();
      const fixture = TestBed.createComponent(EstadoContenidoComponent);
      fixture.componentRef.setInput('estado', caso.estado);
      fixture.detectChanges();
      const elemento: HTMLElement = fixture.nativeElement;
      const icono = fixture.debugElement.query(By.directive(LucideDynamicIcon)).injector.get(LucideDynamicIcon);

      expect(elemento.querySelector('h2')?.textContent).toBe(caso.titulo);
      expect(elemento.querySelector('p')?.textContent).toBe(caso.descripcion);
      expect(icono.lucideIcon()).toBe(caso.icono);
      expect(elemento.querySelector('.conecta-estado__ilustracion')?.getAttribute('aria-hidden')).toBe('true');
      expect(elemento.querySelector('button')).toBeNull();
    });
  }

  it('presenta error personalizado y delega el reintento mediante un evento', async () => {
    await TestBed.configureTestingModule({
      imports: [EstadoContenidoComponent],
    }).compileComponents();
    const fixture = TestBed.createComponent(EstadoContenidoComponent);
    fixture.componentRef.setInput('estado', EstadoContenido.Error);
    fixture.componentRef.setInput('titulo', 'La aplicación no está disponible');
    fixture.componentRef.setInput('descripcion', 'Intenta más tarde.');
    fixture.componentRef.setInput('etiquetaAccion', 'Volver al inicio');
    let solicitudes = 0;
    fixture.componentInstance.accionSolicitada.subscribe(() => solicitudes++);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('La aplicación no está disponible');
    fixture.nativeElement.querySelector('button').click();

    expect(solicitudes).toBe(1);
  });

  it('cambia la apariencia de una única acción sin duplicar su evento', async () => {
    await TestBed.configureTestingModule({
      imports: [EstadoContenidoComponent],
    }).compileComponents();
    const fixture = TestBed.createComponent(EstadoContenidoComponent);
    fixture.componentRef.setInput('estado', EstadoContenido.SinResultados);
    fixture.componentRef.setInput('etiquetaAccion', 'Limpiar filtros');
    let solicitudes = 0;
    fixture.componentInstance.accionSolicitada.subscribe(() => solicitudes++);
    fixture.detectChanges();
    const elemento: HTMLElement = fixture.nativeElement;

    expect(elemento.querySelectorAll('button').length).toBe(1);
    expect(elemento.querySelector('button')?.classList.contains('conecta-accion--contorno')).toBe(false);

    fixture.componentRef.setInput('varianteAccion', VarianteAccionEstadoContenido.Contorno);
    fixture.detectChanges();
    const boton = elemento.querySelector('button');

    expect(elemento.querySelectorAll('button').length).toBe(1);
    expect(boton?.classList.contains('conecta-accion--contorno')).toBe(true);
    expect(boton?.textContent?.trim()).toBe('Limpiar filtros');
    boton?.click();
    expect(solicitudes).toBe(1);
  });

  it('conserva el nombre accesible y el mensaje en modo compacto sin título visible', async () => {
    await TestBed.configureTestingModule({
      imports: [EstadoContenidoComponent],
    }).compileComponents();
    const fixture = TestBed.createComponent(EstadoContenidoComponent);
    fixture.componentRef.setInput('compacto', true);
    fixture.componentRef.setInput('mostrarTitulo', false);
    fixture.componentRef.setInput('titulo', 'Sin notificaciones');
    fixture.componentRef.setInput('descripcion', 'Tus novedades aparecerán aquí.');
    fixture.detectChanges();
    const elemento: HTMLElement = fixture.nativeElement;
    const estado = elemento.querySelector('[role="status"]');

    expect(estado?.classList.contains('conecta-estado--compacto')).toBe(true);
    expect(estado?.getAttribute('aria-label')).toBe('Sin notificaciones');
    expect(elemento.querySelector('h2')).toBeNull();
    expect(elemento.querySelector('p')?.textContent).toBe('Tus novedades aparecerán aquí.');

    fixture.componentRef.setInput('mostrarTitulo', true);
    fixture.detectChanges();
    expect(estado?.getAttribute('aria-label')).toBeNull();
    expect(elemento.querySelector('h2')?.textContent).toBe('Sin notificaciones');
  });

  it('actualiza el mensaje al cambiar de estado y omite etiquetas de acción vacías', async () => {
    await TestBed.configureTestingModule({
      imports: [EstadoContenidoComponent],
    }).compileComponents();
    const fixture = TestBed.createComponent(EstadoContenidoComponent);
    fixture.componentRef.setInput('estado', EstadoContenido.PrimerUso);
    fixture.componentRef.setInput('etiquetaAccion', '   ');
    fixture.detectChanges();
    const elemento: HTMLElement = fixture.nativeElement;
    expect(elemento.querySelector('h2')?.textContent).toBe('Comienza a crear');

    fixture.componentRef.setInput('estado', EstadoContenido.SinResultados);
    fixture.detectChanges();

    expect(elemento.querySelector('h2')?.textContent).toBe('No encontramos resultados');
    expect(elemento.textContent).not.toContain('Comienza a crear');
    expect(elemento.querySelector('button')).toBeNull();
  });
});
