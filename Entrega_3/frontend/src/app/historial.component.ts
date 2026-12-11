import { Component, DestroyRef, EventEmitter, Input, OnInit, Output, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuditoriasService, mensajeError } from './auditorias.service';
import { fechaLocal, nombreEstado, nombrePagina, nombreTema, puntos, Resumen } from './modelos';

@Component({
  selector: 'sem-historial', standalone: true,
  template: `
    <section class="card history-card" aria-label="Listado de auditorías">
      <div class="section-head">
        <h2>{{compacto ? 'Auditorías recientes' : 'Auditorías guardadas'}}</h2>
        @if (compacto) {<button class="text-action" (click)="verTodo.emit()">Ver historial <span aria-hidden="true">→</span></button>}
        @else {<button class="text-action" [disabled]="cargando()" (click)="cargar(true)">Actualizar ↻</button>}
      </div>
      @if (error()) { <p role="alert" class="error">{{error()}} <button class="text-action" [disabled]="cargando()" (click)="cargar(!filas().length)">Reintentar</button></p> }
      @if (filas().length) {
        <div class="table-wrap"><table><thead><tr><th>Página</th><th>Estado</th><th>Diseño</th><th>Fecha</th><th><span class="sr-only">Informe</span></th></tr></thead>
        <tbody>@for (r of filas(); track r.id) {
          <tr><td><strong>{{nombrePagina(r.site)}}</strong><small>{{nombreTema(r.tematica)}}</small></td>
            <td><span class="badge" [attr.data-status]="r.result.status">{{nombreEstado(r.result.status)}}</span></td>
            <td class="numeric">{{puntos(r.diseno.puntuacion)}}<small class="inline"> / 100</small></td>
            <td>{{fechaLocal(r.fecha)}}</td>
            <td><button class="open-row" [disabled]="bloqueado" (click)="seleccion.emit(r.id)" [attr.aria-label]="'Abrir informe de '+nombrePagina(r.site)">Ver <span aria-hidden="true">↗</span></button></td></tr>
        }</tbody></table></div>
      } @else if (!cargando() && !error()) {
        <div class="empty"><span class="empty-icon" aria-hidden="true">≡</span><div><strong>Aún no hay auditorías guardadas</strong><p>Las páginas que analices aparecerán aquí con su resultado.</p></div></div>
      }
      @if (cargando()) {<p class="loading" role="status"><span class="spinner"></span> Consultando historial…</p>}
      @if (!compacto && siguiente() && !cargando() && !error()) {<button class="secondary more" (click)="cargar()">Cargar más</button>}
    </section>`
})
export class HistorialComponent implements OnInit {
  @Input() compacto = false;
  @Input() bloqueado = false;
  @Output() seleccion = new EventEmitter<string>();
  @Output() verTodo = new EventEmitter<void>();
  private api = inject(AuditoriasService);
  private destroyRef = inject(DestroyRef);
  filas = signal<Resumen[]>([]); cargando = signal(false); error = signal(''); siguiente = signal<string | null>(null);
  fechaLocal=fechaLocal; nombreTema=nombreTema; nombrePagina=nombrePagina; puntos=puntos; nombreEstado=nombreEstado;
  ngOnInit() { this.cargar(true); }
  cargar(inicio = false) {
    if (this.cargando()) return;
    this.cargando.set(true); this.error.set('');
    this.api.historial(this.compacto ? 4 : 10, inicio ? undefined : this.siguiente() ?? undefined)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: p => { this.filas.update(f => inicio ? p.elementos : [...f, ...p.elementos]); this.siguiente.set(p.siguiente); this.cargando.set(false); },
        error: e => { this.error.set(mensajeError(e)); this.cargando.set(false); }
      });
  }
}
