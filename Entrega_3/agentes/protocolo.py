import asyncio
import json
import logging
import os
from pathlib import Path
from uuid import UUID

from spade.agent import Agent
from spade.behaviour import CyclicBehaviour
from spade.message import Message
from spade.template import Template

ROLES = ("semantico", "diseno")
COORD = "coordinador@localhost"
PLAZO = int(os.getenv("PLAZO_AGENTES", "25"))
LOG = logging.getLogger("semweb.xmpp")


def ruta_muestra(ticket):
    return Path(os.environ["DIRECTORIO_TRABAJO"]) / (str(UUID(ticket)) + ".json")


def plantilla(accion):
    patron = Template()
    patron.set_metadata("performative", accion)
    patron.set_metadata("ontology", "semweb-auditoria-v1")
    return patron


def mensaje(destino, accion, ticket, cuerpo):
    msg = Message(to=destino)
    msg.thread = ticket
    msg.set_metadata("performative", accion)
    msg.set_metadata("ontology", "semweb-auditoria-v1")
    msg.set_metadata("language", "json")
    msg.body = json.dumps(cuerpo, ensure_ascii=False)
    return msg


class Consultar(CyclicBehaviour):
    async def run(self):
        peticion = await self.receive(timeout=1)
        if not peticion or str(peticion.sender).split("/")[0] != COORD:
            return
        ticket = peticion.thread
        LOG.info("RX request %s -> %s id=%s", COORD, self.agent.jid, ticket)
        try:
            ruta = ruta_muestra(ticket)
            def procesar():
                with ruta.open(encoding="utf-8") as archivo:
                    muestra = json.load(archivo)
                return self.agent.evaluar(muestra)
            datos = {"resultado": await asyncio.to_thread(procesar)}
            accion = "inform"
        except Exception:
            LOG.exception("Error del evaluador id=%s", ticket)
            datos, accion = {"error": "El agente no pudo procesar la muestra."}, "failure"
        await self.send(mensaje(COORD, accion, ticket, datos))
        LOG.info("TX %s %s -> %s id=%s", accion, self.agent.jid, COORD, ticket)


class Recibir(CyclicBehaviour):
    async def run(self):
        respuesta = await self.receive(timeout=1)
        if not respuesta:
            return
        emisor = str(respuesta.sender).split("/")[0]
        clave = (respuesta.thread, emisor)
        espera = self.agent.pendientes.get(clave)
        if espera is None or espera.done():
            return
        accion = respuesta.get_metadata("performative")
        LOG.info("RX %s %s -> %s id=%s", accion, emisor, COORD, respuesta.thread)
        try:
            datos = json.loads(respuesta.body)
            if accion == "failure":
                raise ValueError(datos["error"])
            espera.set_result(datos["resultado"])
        except (ValueError, TypeError, KeyError) as exc:
            espera.set_exception(RuntimeError(f"{emisor}: {exc}"))


class AgenteGateway(Agent):
    async def setup(self):
        self.pendientes = {}
        self.buzon = Recibir()
        self.add_behaviour(self.buzon, plantilla("inform") | plantilla("failure"))

    async def consultar(self, ticket):
        destinos = [rol + "@localhost" for rol in ROLES]
        esperas = [asyncio.get_running_loop().create_future() for _ in destinos]
        for destino, espera in zip(destinos, esperas):
            self.pendientes[ticket, destino] = espera
        async def solicitar(destino):
            await self.buzon.send(mensaje(destino, "request", ticket, {"muestra": ticket}))
            LOG.info("TX request %s -> %s id=%s", COORD, destino, ticket)
        try:
            async with asyncio.timeout(PLAZO):
                await asyncio.gather(*(solicitar(d) for d in destinos))
                return await asyncio.gather(*esperas)
        except TimeoutError:
            LOG.warning("Tiempo de espera agotado id=%s", ticket)
            raise
        finally:
            for destino, espera in zip(destinos, esperas):
                self.pendientes.pop((ticket, destino), None)
                if not espera.done():
                    espera.cancel()
