"""Verificación reproducible del perfil RDF/XML utilizado; requiere Python 3 estándar."""
from pathlib import Path
import json
import xml.etree.ElementTree as ET

BASE = Path(__file__).resolve().parents[1]
NS = {"rdf": "http://www.w3.org/1999/02/22-rdf-syntax-ns#",
      "rdfs": "http://www.w3.org/2000/01/rdf-schema#", "owl": "http://www.w3.org/2002/07/owl#",
      "sw": "https://example.org/semweb#"}
ABOUT = "{" + NS["rdf"] + "}about"
REF = "{" + NS["rdf"] + "}resource"


def comprobar():
    rdf = ET.parse(BASE / "ontologia/mantenimiento_web.owl").getroot()
    nodos = {x.attrib[ABOUT]: x for x in rdf}
    assert len(nodos) == len(rdf), "Identificador OWL repetido"
    for x in rdf.iter():
        ref = x.get(REF, "")
        if ref.startswith("#"):
            assert ref in nodos, ref
    for c in ["SEO", "Accesibilidad", "Rendimiento"]:
        assert nodos["#" + c].find("rdfs:subClassOf", NS).get(REF) == "#BuenasPracticas"
    for estado in ["Critico", "Aceptable", "Excelente"]:
        assert nodos["#" + estado].find("rdf:type", NS).get(REF) == "#EstadoSitio"
    for regla in json.loads((BASE / "mongo/reglas.json").read_text(encoding="utf-8")):
        perfil = nodos["#" + regla["tematica"]]
        requeridas = {nodos[r.get(REF)].find("sw:tipoSchema", NS).text for r in perfil.findall("sw:requiereEntidad", NS)}
        assert requeridas == set(regla["entidadesRequeridas"])
        assert all("https://schema.org/" + t in nodos for t in requeridas)
        print(regla["tematica"], "->", ", ".join(sorted(requeridas)))
    for f in ["Metadatos", "Estilo", "TextoAlternativo", "Carga"]:
        hallazgo = nodos["#Fallo" + f]
        accion = nodos[hallazgo.find("sw:sugiereAccion", NS).get(REF)]
        assert accion.find("rdf:type", NS).get(REF) == "#Recomendacion"
        assert accion.find("rdfs:label", NS).text
    print("OK: referencias, jerarquía de buenas prácticas, estados, perfiles y recomendaciones.")


if __name__ == "__main__":
    comprobar()
