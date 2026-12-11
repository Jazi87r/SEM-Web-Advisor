"""Un proceso por JID para que todos los mensajes atraviesen el servidor XMPP."""
import asyncio
import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory


async def main():
    hijos = []
    with TemporaryDirectory(prefix="semweb-") as carpeta:
        env = {**os.environ, "DIRECTORIO_TRABAJO": carpeta}
        async def lanzar(*argumentos):
            proc = await asyncio.create_subprocess_exec(sys.executable, *argumentos, env=env)
            hijos.append(proc)
        try:
            for rol in ("semantico", "diseno"):
                await lanzar("especialistas.py", rol)
            async with asyncio.timeout(45):
                while not all(Path(carpeta, r + ".listo").exists() for r in ("semantico", "diseno")):
                    if any(p.returncode is not None for p in hijos):
                        raise RuntimeError("No se pudo autenticar uno de los especialistas.")
                    await asyncio.sleep(0.25)
            await lanzar("-m", "uvicorn", "gateway:app", "--host", "0.0.0.0", "--port", "8000")
            await asyncio.wait([asyncio.create_task(p.wait()) for p in hijos],
                               return_when=asyncio.FIRST_COMPLETED)
            raise RuntimeError("Un proceso del sistema multiagente terminó.")
        finally:
            for p in hijos:
                if p.returncode is None:
                    p.terminate()
            await asyncio.gather(*(p.wait() for p in hijos))


if __name__ == "__main__":
    asyncio.run(main())
