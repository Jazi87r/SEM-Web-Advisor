import { Component, ElementRef, EventEmitter, Input, Output, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { nombreTema, Peticion } from './modelos';

@Component({
  selector: 'sem-formulario', standalone: true, imports: [FormsModule],
  template: `
    <div class="launch-grid">
      <section class="card form-card" aria-labelledby="nueva">
        <h2 id="nueva">Nueva auditoría</h2>
        <form #form="ngForm" (ngSubmit)="enviar()">
          <label for="sitio">Dirección de la página</label>
          <div class="url-input"><span aria-hidden="true">↗</span>
            <input #sitio id="sitio" type="url" name="sitio" required maxlength="2048" placeholder="https://ejemplo.com" autocomplete="url" [(ngModel)]="url" [disabled]="ocupado" /></div>
          <label for="tema">Temática</label>
          <select id="tema" name="tema" required [ngModel]="tematica()" (ngModelChange)="elegido=$event" [disabled]="ocupado || !temas.length">
            @for (t of temas; track t) { <option [value]="t">{{ nombreTema(t) }}</option> }
          </select>
          @if (error) { <p class="error" role="alert">{{error}}</p> }
          <button class="primary" type="submit" [disabled]="ocupado || !temas.length">
            @if (ocupado) {<span class="spinner"></span> Analizando página…} @else { Iniciar auditoría <span aria-hidden="true">→</span> }
          </button>
          @if (ocupado) { <p class="live" role="status">Los agentes están revisando la página. El informe aparecerá aquí.</p> }
        </form>
      </section>
      <aside class="samples" aria-labelledby="muestras">
        <div class="sample-head"><span class="sample-symbol" aria-hidden="true">⌘</span><h2 id="muestras">Páginas de prueba</h2></div>
        <p>Elige una página local para completar el formulario.</p>
        @for (e of ejemplos; track e.archivo) {
          <button class="sample" type="button" [disabled]="ocupado || !temas.includes(e.tema)" (click)="usar(e.archivo,e.tema)" [attr.aria-label]="'Usar ejemplo: '+e.nombre">
            <span><strong>{{e.nombre}}</strong><small>{{e.descripcion}}</small></span><span class="sample-arrow" aria-hidden="true">↗</span>
          </button>
        }
      </aside>
    </div>`
})
export class FormularioComponent {
  @Input() temas: string[] = [];
  @Input() ocupado = false;
  @Input() error = '';
  @Output() solicitud = new EventEmitter<Peticion>();
  @ViewChild('sitio') sitio?: ElementRef<HTMLInputElement>;
  url = '';
  elegido = 'Salud';
  nombreTema = nombreTema;
  ejemplos = [
    { archivo: 'salud', tema: 'Salud', nombre: 'Clínica del Río', descripcion: 'Marcado y diseño completos' },
    { archivo: 'educacion', tema: 'EducacionUniversitaria', nombre: 'Catálogo universitario', descripcion: 'Tipografía fuera del perfil' },
    { archivo: 'incompleta', tema: 'Salud', nombre: 'Página incompleta', descripcion: 'Sin entidades semánticas' }
  ];
  tematica() { return this.temas.includes(this.elegido) ? this.elegido : this.temas[0] ?? ''; }
  usar(archivo: string, tema: string) {
    this.url = 'http://127.0.0.1:8000/ejemplos/' + archivo + '.html';
    this.elegido = tema;
    this.sitio?.nativeElement.focus();
  }
  enviar() {
    if (this.ocupado) return;
    const entrada = this.sitio?.nativeElement;
    if (!entrada?.reportValidity()) return;
    this.solicitud.emit({ url: this.url.trim(), tematica: this.tematica() });
  }
}
