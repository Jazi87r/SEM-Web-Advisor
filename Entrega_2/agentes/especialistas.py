import asyncio
import logging
import os
import sys
from pathlib import Path

import html5lib
from spade.agent import Agent

from difusa import mantenimiento
from diseno import evaluar
from protocolo import Consultar, plantilla
from semantica import Ontologia, analizar


class AgenteSemantico(Agent):
    async def setup(self):
        self.ontologia = Ontologia()
        self.add_behaviour(Consultar(), plantilla("request"))

    def evaluar(self, muestra):
        return analizar(muestra["html"], muestra["regla"], self.ontologia)


class AgenteDiseno(Agent):
    async def setup(self):
        self.ontologia = Ontologia()
        self.add_behaviour(Consultar(), plantilla("request"))

    def evaluar(self, muestra):
        informe = evaluar(muestra["html"], muestra["hojas"], muestra["regla"])
        parser = html5lib.HTMLParser()
        parser.parse(muestra["html"])
        mant = mantenimiento(muestra["segundos"], len(parser.errors))
        acciones = []
        if informe["clasificacion"] != "Apropiado":
            acciones.append(self.ontologia.consejo("FalloEstilo"))
        if mant["nivel"] != "Al día":
            acciones.append(self.ontologia.consejo("FalloCarga"))
        return {**informe, "mantenimiento": mant, "recomendaciones": acciones}


async def main(rol):
    clase = {"semantico": AgenteSemantico, "diseno": AgenteDiseno}[rol]
    agente = clase(rol + "@localhost", os.environ["XMPP_PASSWORD"])
    await asyncio.wait_for(agente.start(auto_register=False), 30)
    Path(os.environ["DIRECTORIO_TRABAJO"], rol + ".listo").touch()
    try:
        await agente.client.disconnected_event.wait()
        raise RuntimeError(f"{rol} perdió la conexión XMPP")
    finally:
        await agente.stop()


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(message)s")
    asyncio.run(main(sys.argv[1]))
