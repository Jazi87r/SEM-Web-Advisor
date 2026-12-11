import { Component, Input } from '@angular/core';
import { GraficaDifusaComponent, Zona } from './grafica-difusa.component';
import { fechaLocal, Informe, nombreEstado, nombreTema, puntos } from './modelos';

@Component({
  selector: 'sem-informe', standalone: true, imports: [GraficaDifusaComponent],
  template: `
    <section class="verdict" [attr.data-status]="r.result.status" aria-label="Diagnóstico general">
      <div><span class="verdict-label">Estado general</span><h2>{{nombreEstado(r.result.status)}}</h2>
      <p>Prioridad {{r.result.priority.toLowerCase()}} · {{r.diseno.mantenimiento.nivel}}</p></div>
      <div class="verdict-meta"><strong>{{nombreTema(r.tematica)}}</strong><span>{{fechaLocal(r.fecha)}}</span></div>
    </section>
    <div class="result-grid">
      <section class="card result-card"><h2>Evaluación del diseño</h2>
        <div class="score"><strong>{{puntos(r.diseno.puntuacion)}}</strong><span>/ 100</span><span class="badge" [attr.data-status]="r.diseno.clasificacion">{{r.diseno.clasificacion}}</span></div>
        @for (m of metricas(); track m.nombre) {
          <div class="meter-label"><span>{{m.nombre}}</span><strong>{{puntos(m.valor)}} / 100</strong></div>
          <meter min="0" max="100" [value]="m.valor" [attr.aria-label]="m.nombre"></meter>
        }
        <sem-grafica-difusa [valor]="r.diseno.puntuacion" [zonas]="zonasDiseno" titulo="Diseño"
          leyenda="Triángulos: conjuntos difusos de salida (bajo, medio y alto). La línea marca el centroide que calcula scikit-fuzzy a partir de las dos afinidades."/>
      </section>
      <section class="card result-card"><h2>Entidades semánticas</h2>
        <p class="metric-summary"><strong>{{r.semantica.presentes.length}}</strong> de {{r.semantica.presentes.length + r.semantica.faltantes.length}} requeridas presentes</p>
        <h3>Presentes</h3>
        @if (r.semantica.presentes.length) {<ul class="chips">@for (e of r.semantica.presentes; track e) {<li>✓ {{e}}</li>}</ul>}
        @else {<p>Ninguna entidad requerida presente.</p>}
        <h3>Faltantes</h3>
        @if (r.semantica.faltantes.length) {<ul class="chips missing">@for (e of r.semantica.faltantes; track e) {<li>{{e}}</li>}</ul>}
        @else {<p>Se encontraron todas las entidades requeridas.</p>}
        @if(r.semantica.presentes.length){<details><summary>Ver evidencia por entidad</summary>
          @for(e of r.semantica.presentes; track e){<p><strong>{{e}}</strong> · {{r.semantica.evidencia[e].join(', ')}}</p>}
          <h3>Tipos encontrados por formato</h3>
          @for(f of formatos(); track f.nombre){<p><strong>{{f.nombre}}</strong> · {{f.tipos.length ? f.tipos.join(', ') : 'sin tipos Schema.org'}}</p>}
        </details>}
      </section>
    </div>
    <div class="result-grid">
      <section class="card result-card"><h2>Mantenimiento</h2>
        <dl class="readings"><div><dt>Descarga del HTML</dt><dd>{{puntos(r.diseno.mantenimiento.tiempoDescargaHTML)}} s</dd></div>
        <div><dt>Errores de sintaxis</dt><dd>{{r.diseno.mantenimiento.erroresSintaxis}}</dd></div>
        <div><dt>Imágenes sin atributo alt</dt><dd>{{r.semantica.imagenesSinAlt}}</dd></div>
        <div><dt>Urgencia difusa</dt><dd>{{puntos(r.diseno.mantenimiento.puntuacionUrgencia)}} / 100</dd></div></dl>
        <sem-grafica-difusa [valor]="r.diseno.mantenimiento.puntuacionUrgencia" [zonas]="zonasMantenimiento" titulo="Urgencia"
          leyenda="Entradas: tiempo de descarga del HTML y errores de sintaxis. Tiempo alto y muchos errores llevan la salida hacia Urgente."/>
      </section>
      <section class="card result-card"><h2>Recomendaciones</h2>
        @if (r.recomendaciones.length) {<ul class="actions">@for (a of r.recomendaciones; track $index) {<li>{{a.texto}}</li>}</ul>}
        @else {<p>La auditoría no detectó acciones de mantenimiento pendientes.</p>}
        @for(a of avisos(); track $index) {<p class="notice">{{a}}</p>}
      </section>
    </div>`
})
export class InformeComponent {
  @Input({ required: true }) r!: Informe;
  nombreTema=nombreTema; nombreEstado=nombreEstado; fechaLocal=fechaLocal; puntos=puntos;
  metricas() { return [{nombre: 'Puntuación difusa', valor: this.r.diseno.puntuacion},
    {nombre: 'Afinidad de color', valor: this.r.diseno.afinidadPaleta},
    {nombre: 'Afinidad tipográfica', valor: this.r.diseno.afinidadTipografica}]; }
  avisos() { return [...this.r.semantica.avisos, ...this.r.avisosDescarga]; }
  formatos() { return Object.entries(this.r.semantica.porFormato ?? {}).map(([nombre, tipos]) => ({ nombre, tipos })); }
  // Cortes de los perfiles cargados en ReglasTematicas (aceptableDesde 40, apropiadoDesde 75).
  zonasDiseno: Zona[] = [{ desde: 0, hasta: 40, nombre: 'Inadecuado', tono: 'mal' },
    { desde: 40, hasta: 75, nombre: 'Aceptable', tono: 'medio' }, { desde: 75, hasta: 100, nombre: 'Apropiado', tono: 'bien' }];
  // Cortes de agentes/difusa.py: Al día < 40 <= Preventivo < 70 <= Urgente.
  zonasMantenimiento: Zona[] = [{ desde: 0, hasta: 40, nombre: 'Al día', tono: 'bien' },
    { desde: 40, hasta: 70, nombre: 'Preventivo', tono: 'medio' }, { desde: 70, hasta: 100, nombre: 'Urgente', tono: 'mal' }]
}
