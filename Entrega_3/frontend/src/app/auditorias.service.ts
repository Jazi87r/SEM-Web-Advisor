import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Informe, Pagina, Peticion } from './modelos';

@Injectable({ providedIn: 'root' })
export class AuditoriasService {
  private http = inject(HttpClient);
  temas() { return this.http.get<string[]>('/api/tematicas'); }
  auditar(peticion: Peticion) { return this.http.post<Informe>('/api/auditar', peticion); }
  historial(limite: number, cursor?: string) {
    const params: Record<string, string> = { limite: String(limite) };
    if (cursor) params['cursor'] = cursor;
    return this.http.get<Pagina>('/api/auditorias', { params });
  }
  informe(id: string) { return this.http.get<Informe>('/api/auditorias/' + encodeURIComponent(id)); }
}
export function mensajeError(e: HttpErrorResponse): string {
  return typeof e.error?.error === 'string' ? e.error.error : 'No se pudo conectar con el servicio. Vuelve a intentarlo.';
}
