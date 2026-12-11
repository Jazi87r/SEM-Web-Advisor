// mongosh ejecuta este archivo en el primer arranque del volumen de MongoDB.
const base = db.getSiblingDB("SemWeb");
const reglas = JSON.parse(require("fs").readFileSync("/opt/semweb/reglas.json", "utf8"));
const lista = { bsonType: "array", minItems: 1, uniqueItems: true, items: { bsonType: "string" } };
const regla = {
  bsonType: "object", additionalProperties: false,
  required: ["tematica", "paleta", "tipografias", "entidadesRequeridas", "umbrales"],
  properties: {
    _id: {}, tematica: { bsonType: "string" },
    paleta: { ...lista, items: { bsonType: "string", pattern: "^#[0-9A-Fa-f]{6}$" } },
    tipografias: lista, entidadesRequeridas: lista,
    umbrales: {
      bsonType: "object", additionalProperties: false,
      required: ["distanciaRGB", "aceptableDesde", "apropiadoDesde"],
      properties: {
        distanciaRGB: { minimum: 1, maximum: 442, bsonType: ["int", "double", "long"] },
        aceptableDesde: { minimum: 0, maximum: 100, bsonType: ["int", "double", "long"] },
        apropiadoDesde: { minimum: 0, maximum: 100, bsonType: ["int", "double", "long"] }
      }
    }
  }
};
if (!base.getCollectionNames().includes("ReglasTematicas")) {
  base.createCollection("ReglasTematicas", { validator: { $and: [
    { $jsonSchema: regla }, { $expr: { $lt: ["$umbrales.aceptableDesde", "$umbrales.apropiadoDesde"] } }
  ] } });
}
base.ReglasTematicas.createIndex({ tematica: 1 }, { unique: true });
for (const item of reglas) {
  base.ReglasTematicas.replaceOne({ tematica: item.tematica }, item, { upsert: true });
}
if (!base.getCollectionNames().includes("Auditorias")) {
  base.createCollection("Auditorias");
}
base.Auditorias.createIndex({ fecha: -1 });
print("SemWeb inicializada con " + base.ReglasTematicas.countDocuments() + " temáticas.");
