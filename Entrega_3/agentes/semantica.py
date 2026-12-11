"""Cruce de evidencias de marcado con el perfil formal de cada temática."""
import json
from pathlib import Path

from bs4 import BeautifulSoup
from rdflib import Graph, Namespace, RDF, RDFS, URIRef

SW = Namespace("https://example.org/semweb#")
SCHEMA = "https://schema.org/"
OWL_PATH = Path(__file__).resolve().parent / "ontologia" / "mantenimiento_web.owl"


class Ontologia:
    def __init__(self, archivo=OWL_PATH):
        self.grafo = Graph().parse(archivo, format="xml")

    def requisitos(self, regla):
        perfil = SW[regla["tematica"]]
        tipos = set()
        for descriptor in self.grafo.objects(perfil, SW.requiereEntidad):
            tipos.update(str(v) for v in self.grafo.objects(descriptor, SW.tipoSchema))
        if not tipos or tipos != set(regla["entidadesRequeridas"]):
            raise ValueError("La regla de MongoDB y el perfil OWL no coinciden.")
        return tipos

    def cubre(self, tipo, requisito):
        origen, destino = URIRef(SCHEMA + tipo), URIRef(SCHEMA + requisito)
        return destino in self.grafo.transitive_objects(origen, RDFS.subClassOf)

    def consejo(self, fallo):
        accion = self.grafo.value(SW[fallo], SW.sugiereAccion)
        texto = self.grafo.value(accion, RDFS.label)
        return {"@id": str(accion), "texto": str(texto)}


def contexto_json(contexto, heredado):
    mapa = dict(heredado)
    for valor in contexto if isinstance(contexto, list) else [contexto]:
        if valor is None:
            mapa.clear()
        elif isinstance(valor, str):
            mapa["@vocab"] = SCHEMA if valor.rstrip("/") in ("http://schema.org", "https://schema.org") else ""
        elif isinstance(valor, dict):
            for k, v in valor.items():
                mapa[k] = v.get("@id", "") if isinstance(v, dict) else v
    return mapa


def tipo_schema(valor, mapa):
    if not isinstance(valor, str):
        return None
    if valor in mapa and isinstance(mapa[valor], str):
        valor = mapa[valor]
    if ":" in valor and not valor.startswith(("http:", "https:")):
        prefijo, termino = valor.split(":", 1)
        valor = (mapa.get(prefijo) or "") + termino if mapa.get(prefijo) else valor
    elif ":" not in valor:
        valor = (mapa.get("@vocab") or "") + valor
    for base in ("https://schema.org/", "http://schema.org/"):
        if valor.startswith(base) and valor[len(base):].isidentifier():
            return valor[len(base):]
    return None


def tipos_json(nodo, mapa):
    if isinstance(nodo, list):
        for hijo in nodo:
            yield from tipos_json(hijo, mapa)
    elif isinstance(nodo, dict):
        if "@context" in nodo:
            mapa = contexto_json(nodo["@context"], mapa)
        for k, v in nodo.items():
            if k == "@context":
                continue
            if k == "@type" or mapa.get(k) == "@type":
                for t in v if isinstance(v, list) else [v]:
                    tipo = tipo_schema(t, mapa)
                    if tipo:
                        yield tipo
            else:
                yield from tipos_json(v, mapa)


def tipos_rdfa(tag):
    mapa = {"schema": SCHEMA}
    for ancestro in reversed([tag, *tag.parents]):
        if ancestro.has_attr("vocab"):
            mapa["@vocab"] = ancestro["vocab"]
        tokens = ancestro.get("prefix", "").split()
        mapa.update({p.rstrip(":"): ns for p, ns in zip(tokens[::2], tokens[1::2])})
        mapa.update({k[6:]: v for k, v in ancestro.attrs.items() if k.startswith("xmlns:")})
    for token in tag["typeof"].split():
        tipo = tipo_schema(token, mapa)
        if tipo:
            yield tipo


def analizar(html, regla, ontologia):
    dom = BeautifulSoup(html, "html.parser")
    fuentes = {"JSON-LD": set(), "RDFa": set(), "Open Graph": set()}
    avisos, og = [], {}
    for script in dom.find_all("script"):
        if script.get("type", "").split(";")[0].strip().lower() == "application/ld+json":
            try:
                fuentes["JSON-LD"].update(tipos_json(json.loads(script.get_text()), {}))
            except (ValueError, RecursionError):
                avisos.append("Bloque JSON-LD ilegible")
    for tag in dom.find_all(attrs={"typeof": True}):
        fuentes["RDFa"].update(tipos_rdfa(tag))
    for tag in dom.find_all("meta", content=True):
        clave = tag.get("property") or tag.get("name", "")
        if clave.startswith("og:") and tag["content"].strip():
            og[clave] = tag["content"].strip()
    if og.get("og:type", "").lower() == "website":
        fuentes["Open Graph"].add("WebPage")
    requeridas = ontologia.requisitos(regla)
    tipos = set.union(*fuentes.values())
    evidencia = {r: sorted(t for t in tipos if ontologia.cubre(t, r)) for r in sorted(requeridas)}
    presentes = [r for r, pruebas in evidencia.items() if pruebas]
    faltantes = sorted(requeridas.difference(presentes))
    sin_alt = sum(not img.has_attr("alt") for img in dom.find_all("img"))
    consejos = []
    if faltantes:
        consejos.append(ontologia.consejo("FalloMetadatos"))
    if sin_alt:
        consejos.append(ontologia.consejo("FalloTextoAlternativo"))
    return {"presentes": presentes, "faltantes": faltantes, "evidencia": evidencia,
            "porFormato": {k: sorted(v) for k, v in fuentes.items()}, "openGraph": og,
            "imagenesSinAlt": sin_alt, "avisos": avisos, "recomendaciones": consejos}
