import { MongoClient } from 'mongodb';
import { crearAplicacion } from './aplicacion.js';

const cliente = new MongoClient(process.env.MONGO_URI ?? 'mongodb://mongo:27017', {
  serverSelectionTimeoutMS: 4000
});
await cliente.connect();
const app = crearAplicacion({
  db: cliente.db('SemWeb'), agenteUrl: process.env.AGENTE_URL ?? 'http://xmpp:8000'
});
const server = app.listen(Number(process.env.PORT ?? 3000), '0.0.0.0', () => console.log('API de auditorías lista.'));
function cerrar() {
  server.close(() => cliente.close().then(() => process.exit(0)));
}
process.once('SIGTERM', cerrar);
process.once('SIGINT', cerrar);
