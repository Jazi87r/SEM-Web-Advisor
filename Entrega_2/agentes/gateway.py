import asyncio
import json
import logging
import os
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

import aiohttp
from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from pymongo import MongoClient
from pymongo.errors import PyMongoError

from descarga import capturar, ErrorPagina
from protocolo import AgenteGateway, COORD, ruta_muestra
from semantica import SW

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(message)s")


@asynccontextmanager
async def vida(app):
    mongo = MongoClient(os.environ["MONGO_URI"], serverSelectionTimeoutMS=4000)
    agente = AgenteGateway(COORD, os.environ["XMPP_PASSWORD"])
    try:
        await asyncio.to_thread(mongo.admin.command, "ping")
        await asyncio.wait_for(agente.start(auto_register=False), timeout=30)
        app.state.agente, app.state.db = agente, mongo.SemWeb
        yield
    finally:
        if agente.is_alive():
            await agente.stop()
        mongo.close()


app = FastAPI(title="SEM-Web-Advisor | AgenteGateway", lifespan=vida)
app.mount("/ejemplos", StaticFiles(directory=Path(__file__).parent / "pruebas" / "paginas"), name="ejemplos")


class Peticion(BaseModel):
    url: str = Field(min_length=8, max_length=2048)
    tematica: str = Field(min_length=1, max_length=80)


def consolidar(ticket, peticion, muestra, sem, dis):
    nivel = dis["mantenimiento"]["nivel"]
    if dis["clasificacion"] == "Inadecuado" or nivel == "Urgente" or not sem["presentes"]:
        estado, prioridad = "Critico", "Alta"
    elif sem["faltantes"] or sem["imagenesSinAlt"] or sem["avisos"] or muestra["avisosDescarga"] or dis["clasificacion"] == "Aceptable" or nivel == "Preventivo":
        estado, prioridad = "Aceptable", "Media"
    else:
        estado, prioridad = "Excelente", "Baja"
    etiquetas = []
    if sem["faltantes"] or sem["avisos"]:
        etiquetas.append("SEO")
    if sem["imagenesSinAlt"] or dis["clasificacion"] != "Apropiado":
        etiquetas.append("Accesibilidad")
    if nivel != "Al día":
        etiquetas.append("Rendimiento")
    # Enlaza términos propios de auditoría con el vocabulario del proyecto.
    # Los mapas de evidencia técnica se conservan como literales JSON-LD 1.1.
    contexto = {"@version": 1.1, "@vocab": str(SW), "AuditReport": str(SW.InformeAuditoria),
                "site": {"@id": "https://schema.org/url", "@type": "@id"},
                "fecha": {"@id": "https://schema.org/dateCreated", "@type": "http://www.w3.org/2001/XMLSchema#dateTime"},
                "tieneEstado": {"@id": str(SW.tieneEstado), "@type": "@id"},
                "puntuacion": {"@id": str(SW.puntuacion), "@type": "http://www.w3.org/2001/XMLSchema#decimal"}}
    for propiedad in ("evidencia", "porFormato", "openGraph", "colores", "fuentes"):
        contexto[propiedad] = {"@id": str(SW[propiedad]), "@type": "@json"}
    return {"@context": contexto, "@id": "urn:uuid:" + ticket, "@type": "AuditReport",
            "site": peticion.url, "urlFinal": muestra["urlFinal"], "tematica": peticion.tematica,
            "fecha": datetime.now(timezone.utc).isoformat(), "tieneEstado": str(SW[estado]),
            "result": {"status": estado, "priority": prioridad, "tags": etiquetas},
            "semantica": sem, "diseno": dis, "avisosDescarga": muestra["avisosDescarga"],
            "recomendaciones": sem["recomendaciones"] + dis["recomendaciones"]}


@app.get("/salud")
async def salud():
    if not app.state.agente.is_alive() or app.state.agente.client.disconnected_event.is_set():
        raise HTTPException(503, "Sin conexión XMPP.")
    try:
        await asyncio.to_thread(app.state.db.command, "ping")
    except PyMongoError:
        raise HTTPException(503, "MongoDB no disponible.")
    return {"servicio": "AgenteGateway", "estado": "listo"}


@app.post("/auditar", status_code=201)
async def auditar(peticion: Peticion):
    db, agente = app.state.db, app.state.agente
    ticket = str(uuid4())
    ruta = ruta_muestra(ticket)
    try:
        regla = await asyncio.to_thread(db.ReglasTematicas.find_one, {"tematica": peticion.tematica}, {"_id": 0})
        if not regla:
            raise HTTPException(422, "Temática desconocida. Consulte ReglasTematicas.")
        if agente.client.disconnected_event.is_set():
            raise HTTPException(503, "El coordinador perdió la conexión XMPP.")
        muestra = await capturar(peticion.url)
        await asyncio.to_thread(ruta.write_text, json.dumps({**muestra, "regla": regla}), encoding="utf-8")
        sem, dis = await agente.consultar(ticket)
        informe = consolidar(ticket, peticion, muestra, sem, dis)
        await asyncio.to_thread(db.Auditorias.insert_one, {"_id": ticket, **informe})
        return informe
    except TimeoutError:
        raise HTTPException(504, f"Tiempo de espera agotado. Auditoría {ticket}.")
    except (ErrorPagina, aiohttp.ClientError, ValueError) as exc:
        raise HTTPException(422, f"No se pudo analizar la URL. {exc}")
    except PyMongoError:
        raise HTTPException(503, "MongoDB no pudo completar la operación.")
    except RuntimeError as exc:
        raise HTTPException(502, str(exc))
    finally:
        ruta.unlink(missing_ok=True)
