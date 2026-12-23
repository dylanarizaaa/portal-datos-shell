import { TestBed } from '@angular/core/testing';
import { NivelNotificacion } from '@inter/mf-contrato';

import type { NotificacionVista } from '../../models/notificacion-vista.model';
import { ItemNotificacionComponent } from './item-notificacion.component';

describe('ItemNotificacionComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('presenta texto plano y comunica la clave sin navegar ni modificar la lectura', async () => {
    await TestBed.configureTestingModule({
      imports: [ItemNotificacionComponent],
    }).compileComponents();
    const fixture = TestBed.createComponent(ItemNotificacionComponent);
    const notificacion: NotificacionVista = {
      clave: 'planeacion:resultado',
      leida: false,
      notificacion: {
        id: 'resultado',
        titulo: '<strong>Proceso finalizado</strong>',
        texto: 'El resultado ya está disponible.',
        nivel: NivelNotificacion.Exito,
      },
    };
    fixture.componentRef.setInput('notificacion', notificacion);
    const claves: string[] = [];
    fixture.componentInstance.seleccionar.subscribe((clave) => claves.push(clave));
    fixture.detectChanges();
    const boton: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    expect(boton.querySelector('strong')).toBeNull();
    expect(boton.textContent).toContain('<strong>Proceso finalizado</strong>');
    expect(boton.textContent).not.toContain('Sin leer');
    expect(boton.textContent).not.toContain('Éxito');
    expect(boton.getAttribute('aria-label')).toContain('Éxito. Sin leer');
    expect(boton.querySelector('.punto')).not.toBeNull();
    boton.click();
    expect(claves).toEqual(['planeacion:resultado']);
    expect(notificacion.leida).toBe(false);

    fixture.componentRef.setInput('notificacion', { ...notificacion, leida: true });
    fixture.detectChanges();
    expect(boton.querySelector('.punto')).toBeNull();
    expect(boton.getAttribute('aria-label')).toContain('Éxito. Leída');
    expect(boton.textContent).not.toContain('Leída');
  });
});
