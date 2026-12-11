// Prueba por la entrada HTTP del panel (Nginx → Express → agentes).
// Usa solo módulos incluidos en Node 22. Crea dos auditorías de demostración.
import assert from 'node:assert/strict';

const origen = process.env.PANEL_URL || 'http://frontend';
const endpoint = path => new URL(path, origen);
async function json(path, init) {
  const r = await fetch(endpoint(path), init);
  const data = await r.json();
  assert.ok(r.ok, r.status + ' ' + JSON.stringify(data));
  return { data, status: r.status };
}
const portada = await fetch(endpoint('/'));
assert.ok(portada.ok && (await portada.text()).includes('<sem-app>'), 'Falta el frontend Angular');
assert.ok((await json('/api/tematicas')).data.includes('Salud'));
const ids = [];
for (const [archivo, clase, faltan] of [['salud', 'Apropiado', 0], ['incompleta', 'Inadecuado', 3]]) {
  const body = {url: 'http://127.0.0.1:8000/ejemplos/' + archivo + '.html', tematica: 'Salud'};
  const {data, status} = await json('/api/auditar', {
    method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(body)
  });
  assert.equal(status, 201);
  assert.equal(data.diseno.clasificacion, clase);
  assert.equal(data.semantica.faltantes.length, faltan);
  assert.ok(data['@context']);
  const id = data['@id'].slice('urn:uuid:'.length);
  assert.deepEqual((await json('/api/auditorias/' + id)).data, data);
  ids.push(id);
  console.log('OK', archivo, clase, data.diseno.puntuacion, 'faltantes:', faltan, 'id:', id);
}
const vistos = new Set();
let cursor = '';
do {
  const pagina = (await json('/api/auditorias?limite=1' + (cursor ? '&cursor=' + encodeURIComponent(cursor) : ''))).data;
  for (const r of pagina.elementos) { assert.ok(!vistos.has(r.id)); vistos.add(r.id); }
  cursor = pagina.siguiente;
} while (cursor && ids.some(id => !vistos.has(id)));
assert.ok(ids.every(id => vistos.has(id)));
console.log('OK historial paginado: ambas auditorías guardadas se recuperan sin repetir el análisis.');
