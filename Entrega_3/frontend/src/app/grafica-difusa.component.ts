import { Component, Input } from '@angular/core';
import { puntos } from './modelos';

export interface Zona { desde: number; hasta: number; nombre: string; tono: 'bien' | 'medio' | 'mal'; }

// Conjuntos de salida de agentes/difusa.py (bajo, medio, alto) sobre el eje 0-100.
const CONJUNTOS: ReadonlyArray<readonly [number, number, number]> = [[0, 0, 45], [25, 52, 80], [60, 100, 100]];
const IZQ = 28, DER = 308, BASE = 112, CIMA = 34;

@Component({
  selector: 'sem-grafica-difusa', standalone: true,
  template: `
    <figure class="fuzzy">
      <svg viewBox="0 0 320 150" role="img" [attr.aria-label]="descripcion()">
        @for (z of zonas; track z.nombre) {
          <rect [attr.x]="x(z.desde)" y="8" [attr.width]="x(z.hasta) - x(z.desde)" height="104" [attr.class]="'zona ' + z.tono"
            [class.activa]="valor >= z.desde && (valor < z.hasta || z.hasta === 100)"/>
          <text [attr.x]="(x(z.desde) + x(z.hasta)) / 2" y="22" text-anchor="middle" class="zona-txt">{{z.nombre}}</text>
        }
        @for (c of curvas; track $index) { <polygon [attr.points]="c" class="conjunto"/> }
        <line [attr.x1]="x(0)" [attr.x2]="x(100)" y1="112" y2="112" class="eje"/>
        @for (t of marcas; track t) { <text [attr.x]="x(t)" y="125" text-anchor="middle" class="eje-txt">{{t}}</text> }
        <line [attr.x1]="x(valor)" [attr.x2]="x(valor)" y1="30" y2="112" class="valor"/>
        <circle [attr.cx]="x(valor)" cy="112" r="4.5" class="valor-punto"/>
        <text [attr.x]="x(valor)" y="143" [attr.text-anchor]="ancla()" class="valor-txt">{{titulo}}: {{puntos(valor)}}</text>
      </svg>
      <figcaption>{{leyenda}}</figcaption>
    </figure>`
})
export class GraficaDifusaComponent {
  @Input({ required: true }) valor = 0;
  @Input({ required: true }) zonas: Zona[] = [];
  @Input() titulo = 'Resultado';
  @Input() leyenda = '';
  puntos = puntos;
  marcas = [0, 25, 50, 75, 100];
  curvas = CONJUNTOS.map(([a, b, c]) =>
    [[a, BASE], [b, CIMA], [c, BASE]].map(([v, y]) => this.x(v) + ',' + y).join(' '));
  x(v: number) { return IZQ + (DER - IZQ) * Math.min(100, Math.max(0, v)) / 100; }
  ancla() { return this.valor < 15 ? 'start' : this.valor > 85 ? 'end' : 'middle'; }
  descripcion() {
    const zona = this.zonas.find(z => this.valor >= z.desde && (this.valor < z.hasta || z.hasta === 100));
    return `${this.titulo} ${puntos(this.valor)} de 100` + (zona ? `, zona ${zona.nombre}` : '');
  }
}
