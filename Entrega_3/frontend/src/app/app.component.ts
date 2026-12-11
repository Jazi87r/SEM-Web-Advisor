import { Component, inject, signal } from '@angular/core';
import { AuditoriasService, mensajeError } from './auditorias.service';
import { FormularioComponent } from './formulario.component';
import { HistorialComponent } from './historial.component';
import { InformeComponent } from './informe.component';
import { Informe, nombrePagina, Peticion } from './modelos';

type Vista = 'inicio' | 'historial' | 'informe';

@Component({
  selector: 'sem-app', standalone: true,
  imports: [FormularioComponent, HistorialComponent, InformeComponent],
  template: `
    <a class="skip" href="#contenido">Saltar al contenido</a>
    <header class="top"><div class="top-inner">
      <a class="brand" href="#contenido" (click)="$event.preventDefault(); ir('inicio')">
        <img src="icon.svg" width="34" height="34" alt=""><span>SEM-Web-Advisor</span></a>
      <nav aria-label="Navegación principal">
        <button [class.active]="seccion()==='inicio'" [attr.aria-current]="seccion()==='inicio'?'page':null" [disabled]="ocupado()" (click)="ir('inicio')">Panel</button>
        <button [class.active]="seccion()==='historial'" [attr.aria-current]="seccion()==='historial'?'page':null" [disabled]="ocupado()" (click)="ir('historial')">Historial</button>
      </nav>
    </div></header>
    <main id="contenido" tabindex="-1">
    @if (vista()==='informe' && resultado(); as r) {
      <button class="back text-action" (click)="ir(origen)">← Volver al {{origen==='historial'?'historial':'panel'}}</button>
      <div class="intro report-intro"><h1>{{nombrePagina(r.site)}}</h1><p class="source-url">{{r.site}}</p></div>
      <sem-informe [r]="r" />
    } @else if (vista()==='historial') {
      <div class="intro"><h1>Historial</h1><p>Consulta los diagnósticos que ya guardaste.</p></div>
      @if (detalleError()) {<p class="error" role="alert">{{detalleError()}}</p>}
      @if (leyendo()) {<p class="loading" role="status">Abriendo informe…</p>}
      <sem-historial [bloqueado]="ocupado()" (seleccion)="abrir($event)"/>
    } @else {
      <div class="intro"><h1>Auditorías web</h1><p>Evalúa el contenido semántico, el diseño y el mantenimiento de una página.</p></div>
      @if (temasError()) { <p class="error" role="alert">{{temasError()}} <button class="text-action" (click)="cargarTemas()">Reintentar</button></p> }
      <sem-formulario [temas]="temas()" [ocupado]="ocupado()" [error]="error()" (solicitud)="auditar($event)"/>
      @if (detalleError()) {<p class="error" role="alert">{{detalleError()}}</p>}
      @if (leyendo()) {<p class="loading" role="status">Abriendo informe…</p>}
      <sem-historial [compacto]="true" [bloqueado]="ocupado()" (seleccion)="abrir($event)" (verTodo)="ir('historial')"/>
    }
    </main>`
})
export class AppComponent {
  private api = inject(AuditoriasService);
  vista = signal<Vista>('inicio');
  origen: 'inicio' | 'historial' = 'inicio';
  temas = signal<string[]>([]); temasError = signal('');
  enviando = signal(false); leyendo = signal(false);
  error = signal(''); detalleError = signal(''); resultado = signal<Informe | null>(null);
  nombrePagina=nombrePagina;
  constructor() { this.cargarTemas(); }
  ocupado() { return this.enviando() || this.leyendo(); }
  seccion() { return this.vista()==='informe' ? this.origen : this.vista(); }
  cargarTemas() {
    this.temasError.set('');
    this.api.temas().subscribe({
      next: t => { this.temas.set(t); if (!t.length) this.temasError.set('No hay perfiles temáticos cargados en MongoDB.'); },
      error: e => this.temasError.set(mensajeError(e))
    });
  }
  ir(v: 'inicio'|'historial') {
    if (this.ocupado()) return;
    this.vista.set(v); this.error.set(''); this.detalleError.set(''); this.subir();
  }
  private mostrar(r: Informe) {
    this.origen = this.vista()==='historial' ? 'historial' : 'inicio';
    this.resultado.set(r); this.vista.set('informe'); this.subir();
  }
  private subir() { window.scrollTo(0,0); document.getElementById('contenido')?.focus({preventScroll:true}); }
  auditar(p: Peticion) {
    if (this.ocupado()) return;
    this.enviando.set(true); this.error.set('');
    this.api.auditar(p).subscribe({
      next: r => { this.enviando.set(false); this.mostrar(r); },
      error: e => { this.enviando.set(false); this.error.set(mensajeError(e)); }
    });
  }
  abrir(id: string) {
    if (this.ocupado()) return;
    this.leyendo.set(true); this.detalleError.set('');
    this.api.informe(id).subscribe({
      next: r => { this.leyendo.set(false); this.mostrar(r); },
      error: e => { this.leyendo.set(false); this.detalleError.set(mensajeError(e)); }
    });
  }
}
