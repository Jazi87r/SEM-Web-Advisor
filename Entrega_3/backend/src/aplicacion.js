import express from 'express';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CAMPOS_RESUMEN = { fecha: 1, site: 1, tematica: 1, '@id': 1, result: 1, 'diseno.puntuacion': 1 };

function urlWeb(valor) {
  if (typeof valor !== 'string' || valor.length > 2048) return null;
  try {
    const url = new URL(valor.trim());
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}

function leerCursor(token) {
  if (typeof token !== 'string' || token.length > 256) return null;
  try {
    const [fecha, id] = JSON.parse(Buffer.from(token, 'base64url').toString('utf8'));
    if (typeof fecha !== 'string' || !Number.isFinite(Date.parse(fecha)) || !UUID.test(id)) return null;
    return { fecha, id };
  } catch {
    return null;
  }
}

export function crearAplicacion({ db, agenteUrl, fetchAgente = fetch, plazoMs = 55000 }) {
  const app = express();
  const auditorias = db.collection('Auditorias');
  const reglas = db.collection('ReglasTematicas');
  app.disable('x-powered-by');
  app.use('/api', express.json({ limit: '8kb' }));
  app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

  app.get('/api/salud', async (_req, res) => {
    await db.command({ ping: 1 });
    res.json({ estado: 'listo' });
  });

  app.get('/api/tematicas', async (_req, res) => {
    const temas = await reglas.find({}, { projection: { _id: 0, tematica: 1 } }).sort({ tematica: 1 }).toArray();
    res.json(temas.map(r => r.tematica));
  });

  app.post('/api/auditar', async (req, res) => {
    const url = urlWeb(req.body?.url);
    const tematica = req.body?.tematica;
    if (!url) return res.status(422).json({ error: 'Escribe una URL HTTP o HTTPS completa, sin credenciales.' });
    if (typeof tematica !== 'string' || !tematica.trim() || tematica.length > 80 ||
        !await reglas.findOne({ tematica }, { projection: { _id: 1 } })) {
      return res.status(422).json({ error: 'Selecciona una temática disponible.' });
    }
    const signal = AbortSignal.timeout(plazoMs);
    try {
      const upstream = await fetchAgente(new URL('/auditar', agenteUrl), {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, tematica }), signal
      });
      const datos = await upstream.json();
      if (!upstream.ok) {
        const codigo = [400, 422, 502, 503, 504].includes(upstream.status) ? upstream.status : 502;
        return res.status(codigo).json({ error: typeof datos?.detail === 'string' ? datos.detail : 'Los agentes no pudieron analizar esta URL.' });
      }
      if (!datos?.['@id'] || !datos.result || !datos.semantica || !datos.diseno) {
        return res.status(502).json({ error: 'El coordinador devolvió un informe incompleto.' });
      }
      return res.status(201).json(datos);
    } catch {
      return signal.aborted
        ? res.status(504).json({ error: 'Se agotó el tiempo de la auditoría. Consulta el historial antes de repetirla.' })
        : res.status(502).json({ error: 'No se pudo obtener una respuesta del coordinador.' });
    }
  });

  app.get('/api/auditorias', async (req, res) => {
    const limite = Number(req.query.limite ?? 10);
    if (!Number.isInteger(limite) || limite < 1 || limite > 50) {
      return res.status(400).json({ error: 'El límite debe estar entre 1 y 50.' });
    }
    const cursor = req.query.cursor === undefined ? undefined : leerCursor(req.query.cursor);
    if (cursor === null) return res.status(400).json({ error: 'Página de historial inválida.' });
    const filtro = cursor ? { $or: [
      { fecha: { $lt: cursor.fecha } }, { fecha: cursor.fecha, _id: { $lt: cursor.id } }
    ] } : {};
    const filas = await auditorias.find(filtro, { projection: CAMPOS_RESUMEN })
      .sort({ fecha: -1, _id: -1 }).limit(limite + 1).toArray();
    const pagina = filas.slice(0, limite);
    const ultima = pagina.at(-1);
    const siguiente = filas.length > limite
      ? Buffer.from(JSON.stringify([ultima.fecha, ultima._id])).toString('base64url') : null;
    res.json({ elementos: pagina.map(({ _id, ...r }) => ({ id: _id, ...r })), siguiente });
  });

  app.get('/api/auditorias/:id', async (req, res) => {
    if (!UUID.test(req.params.id)) return res.status(400).json({ error: 'Identificador de auditoría inválido.' });
    const informe = await auditorias.findOne({ _id: req.params.id }, { projection: { _id: 0 } });
    if (!informe) return res.status(404).json({ error: 'No se encontró la auditoría guardada.' });
    res.json(informe);
  });

  app.use('/api', (_req, res) => res.status(404).json({ error: 'Ruta desconocida.' }));
  app.use((err, _req, res, next) => {
    if (res.headersSent) return next(err);
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'JSON inválido.' });
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'La petición es demasiado grande.' });
    if (err.name?.startsWith('Mongo')) return res.status(503).json({ error: 'MongoDB no está disponible.' });
    console.error(err.message);
    return res.status(500).json({ error: 'No se pudo completar la operación.' });
  });
  return app;
}
