export type Estado = 'Excelente' | 'Aceptable' | 'Critico';
export interface Diagnostico { status: Estado; priority: string; tags: string[]; }
export interface Resumen {
  id: string; '@id': string; site: string; tematica: string; fecha: string;
  result: Diagnostico; diseno: { puntuacion: number };
}
export interface Pagina { elementos: Resumen[]; siguiente: string | null; }
export interface Peticion { url: string; tematica: string; }
export interface Informe {
  '@id': string; '@context': Record<string, unknown>; '@type': string;
  site: string; urlFinal: string; fecha: string; tematica: string; result: Diagnostico;
  semantica: {
    presentes: string[]; faltantes: string[]; evidencia: Record<string, string[]>;
    porFormato: Record<string, string[]>;
    imagenesSinAlt: number; avisos: string[];
  };
  diseno: {
    puntuacion: number; clasificacion: 'Apropiado' | 'Aceptable' | 'Inadecuado';
    afinidadPaleta: number; afinidadTipografica: number;
    mantenimiento: { nivel: string; erroresSintaxis: number; tiempoDescargaHTML: number; puntuacionUrgencia: number };
  };
  avisosDescarga: string[];
  recomendaciones: Array<{ '@id': string; texto: string }>;
}
export function nombreTema(t: string): string {
  return t === 'EducacionUniversitaria' ? 'Educación universitaria' : t;
}
export function nombreEstado(e: Estado): string { return e === 'Critico' ? 'Crítico' : e; }
export function nombrePagina(url: string): string {
  try {
    const u = new URL(url);
    const ejemplos: Record<string, string> = {
      '/ejemplos/salud.html': 'Clínica del Río', '/ejemplos/educacion.html': 'Catálogo universitario',
      '/ejemplos/incompleta.html': 'Página incompleta'
    };
    return (u.origin === 'http://127.0.0.1:8000' ? ejemplos[u.pathname] : undefined) || u.hostname;
  } catch { return url; }
}
export function fechaLocal(fecha: string): string {
  return new Intl.DateTimeFormat('es-CO', {day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'}).format(new Date(fecha));
}
export function puntos(n: number): string {
  return new Intl.NumberFormat('es-CO', {maximumFractionDigits: 2}).format(n);
}
