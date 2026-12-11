import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { crearAplicacion } from '../src/aplicacion.js';

const id = 'ee918a60-252a-4743-9fc9-1800b88c461b';
const peticion = { url: 'https://example.org/', tematica: 'Salud' };
const informe = { '@id': 'urn:uuid:' + id, result: {}, semantica: {}, diseno: {} };

async function entorno(t, fetchAgente, plazoMs = 1000) {
  const reglas = { findOne: async filtro => filtro.tematica === 'Salud' ? {} : null };
  const docs = { findOne: async filtro => filtro._id === id ? informe : null };
  const db = { collection: nombre => nombre === 'Auditorias' ? docs : reglas };
  const app = crearAplicacion({ db, fetchAgente, plazoMs, agenteUrl: 'http://coordinador.invalid:8000' });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
  const base = 'http://127.0.0.1:' + server.address().port;
  return { get: ruta => fetch(base + ruta), post: datos => fetch(base + '/api/auditar', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos)
  }) };
}

test('delega solo la URL y la temática; devuelve el informe', async t => {
  const api = await entorno(t, async (url, opciones) => {
    assert.equal(url.pathname, '/auditar');
    assert.deepEqual(JSON.parse(opciones.body), peticion);
    return Response.json(informe, { status: 201 });
  });
  const r = await api.post({ ...peticion, extra: true });
  assert.equal(r.status, 201); assert.deepEqual(await r.json(), informe);
});
test('rechaza URL o temática inválida antes de llamar a los agentes', async t => {
  const api = await entorno(t, () => assert.fail('No debe delegar'));
  for (const p of [{ ...peticion, url: 'archivo' }, { ...peticion, url: 'ftp://example.org' },
    { ...peticion, tematica: 'Desconocida' }, { ...peticion, tematica: {} }]) {
    assert.equal((await api.post(p)).status, 422);
  }
});
test('comunica una URL caída, un fallo de transporte y un tiempo agotado', async t => {
  const caida = await entorno(t, () => Response.json({detail: 'No se pudo analizar la URL.'}, {status: 422}));
  assert.equal((await caida.post(peticion)).status, 422);
  const fallo = await entorno(t, () => { throw Error('conexión'); });
  assert.equal((await fallo.post(peticion)).status, 502);
  const lento = await entorno(t, (_url, {signal}) => new Promise((_ok, fail) =>
    signal.addEventListener('abort', () => fail(signal.reason), {once:true})), 50);
  assert.equal((await lento.post(peticion)).status, 504);
});
test('el historial lee el documento y detecta identificadores y paginación inválidos', async t => {
  const api = await entorno(t, () => assert.fail('Una lectura no debe iniciar auditorías'));
  assert.deepEqual(await (await api.get('/api/auditorias/' + id)).json(), informe);
  assert.equal((await api.get('/api/auditorias/00000000-0000-0000-0000-000000000000')).status, 404);
  for (const ruta of ['/api/auditorias/abc', '/api/auditorias?limite=0', '/api/auditorias?cursor=zzz']) {
    assert.equal((await api.get(ruta)).status, 400);
  }
});
