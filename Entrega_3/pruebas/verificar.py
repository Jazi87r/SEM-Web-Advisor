"""Prueba integral desde el contenedor de agentes. Comprueba HTTP, agentes y MongoDB."""
import json
import os
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from pymongo import MongoClient

BASE = "http://127.0.0.1:8000"


def auditar(pagina, tema):
    datos = json.dumps({"url": BASE + "/ejemplos/" + pagina + ".html", "tematica": tema}).encode()
    req = Request(BASE + "/auditar", data=datos, headers={"Content-Type": "application/json"})
    with urlopen(req, timeout=60) as r:
        assert r.status == 201
        return json.load(r)


def main():
    casos = [("salud", "Salud", "Apropiado", []),
             ("educacion", "EducacionUniversitaria", "Aceptable", []),
             ("incompleta", "Salud", "Inadecuado", ["MedicalOrganization", "MedicalWebPage", "Physician"])]
    with MongoClient(os.environ["MONGO_URI"], serverSelectionTimeoutMS=4000) as cliente:
        for pagina, tema, clase, faltan in casos:
            r = auditar(pagina, tema)
            ticket = r["@id"].split(":")[-1]
            assert r["diseno"]["clasificacion"] == clase, r["diseno"]
            assert r["semantica"]["faltantes"] == faltan, r["semantica"]
            assert "@context" in r and r["@type"] == "AuditReport"
            if pagina == "salud":
                assert r["semantica"]["evidencia"]["MedicalOrganization"] == ["Hospital"]
                assert all(r["semantica"]["porFormato"].values())
            if pagina == "incompleta":
                assert r["semantica"]["imagenesSinAlt"] == 1
            guardado = cliente.SemWeb.Auditorias.find_one({"_id": ticket})
            assert guardado and guardado.pop("_id") == ticket and guardado == r
            print(f"OK {pagina}: {clase}, puntuación {r['diseno']['puntuacion']}, faltantes {faltan}, id={ticket}")
        try:
            auditar("salud", "Inexistente")
        except HTTPError as e:
            assert e.code == 422
        else:
            raise AssertionError("Una temática inexistente debe producir HTTP 422.")


if __name__ == "__main__":
    main()
