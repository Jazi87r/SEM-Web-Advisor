"""Descarga acotada de HTML y hojas CSS de la misma procedencia."""
import ipaddress
import socket
from time import perf_counter
from urllib.parse import urljoin, urlsplit, urldefrag

import aiohttp
from aiohttp.abc import AbstractResolver
from bs4 import BeautifulSoup

LIMITE_HTML = 1024 * 1024
LIMITE_CSS = 256 * 1024


class ErrorPagina(ValueError):
    pass


def es_publica(ip):
    direccion = ipaddress.ip_address(ip)
    return direccion.is_global and not direccion.is_multicast


class ResolverPublico(AbstractResolver):
    def __init__(self):
        self.base = aiohttp.ThreadedResolver()

    async def resolve(self, host, port=0, family=socket.AF_INET):
        entradas = await self.base.resolve(host, port, family)
        if not entradas or any(not es_publica(e["host"]) for e in entradas):
            raise ErrorPagina("La URL debe ser pública o pertenecer a los ejemplos locales.")
        return entradas

    async def close(self):
        await self.base.close()


def validar(url):
    p = urlsplit(url)
    if p.scheme not in {"http", "https"} or not p.hostname or p.username is not None or p.password is not None:
        raise ErrorPagina("Se necesita una URL HTTP o HTTPS sin credenciales.")
    if p.netloc == "127.0.0.1:8000" and p.scheme == "http" and p.path in {
        "/ejemplos/salud.html", "/ejemplos/educacion.html", "/ejemplos/incompleta.html", "/ejemplos/salud.css"
    }:
        return
    try:
        ip = ipaddress.ip_address(p.hostname)
    except ValueError:
        if p.hostname.lower().rstrip(".") == "localhost":
            raise ErrorPagina("Para las muestras locales, use la URL indicada en el README.")
    else:
        if not es_publica(ip):
            raise ErrorPagina("La dirección de red está fuera del alcance de la auditoría.")


async def recurso(sesion, url, mime, limite, origen=None):
    for _ in range(5):
        validar(url)
        if origen and urlsplit(url)[:2] != origen:
            raise ErrorPagina("La hoja de estilos redirige a otro origen.")
        async with sesion.get(url, allow_redirects=False) as r:
            if r.status in {301, 302, 303, 307, 308} and r.headers.get("Location"):
                url = urljoin(str(r.url), r.headers["Location"])
                continue
            if r.status >= 400 or r.content_type.lower() not in mime:
                raise ErrorPagina(f"Respuesta HTTP {r.status} con tipo {r.content_type}.")
            datos = bytearray()
            async for tramo in r.content.iter_chunked(32768):
                datos.extend(tramo)
                if len(datos) > limite:
                    raise ErrorPagina("El recurso supera el tamaño máximo permitido.")
            try:
                contenido = datos.decode(r.charset or "utf-8", errors="replace")
            except LookupError:
                contenido = datos.decode("utf-8", errors="replace")
            return contenido, str(r.url)
    raise ErrorPagina("Demasiadas redirecciones.")


async def capturar(url):
    import asyncio
    conector = aiohttp.TCPConnector(resolver=ResolverPublico(), use_dns_cache=False)
    async with aiohttp.ClientSession(connector=conector, timeout=aiohttp.ClientTimeout(total=8),
                                     headers={"User-Agent": "SEM-Web-Advisor/1.0"}) as sesion:
        inicio = perf_counter()
        html, final = await recurso(sesion, url, {"text/html", "application/xhtml+xml"}, LIMITE_HTML)
        segundos = perf_counter() - inicio
        dom = BeautifulSoup(html, "html.parser")
        origen = urlsplit(final)[:2]
        base = dom.find("base", href=True)
        base_url = urljoin(final, base["href"]) if base else final
        enlaces, avisos = [], []
        for link in dom.find_all("link", href=True):
            if "stylesheet" not in [r.lower() for r in link.get("rel", [])]:
                continue
            href = urldefrag(urljoin(base_url, link["href"]))[0]
            if urlsplit(href)[:2] == origen and href not in enlaces:
                enlaces.append(href)
        async def hoja(href):
            try:
                css, _ = await recurso(sesion, href, {"text/css"}, LIMITE_CSS, origen)
                return css
            except (ValueError, aiohttp.ClientError, TimeoutError):
                avisos.append("Hoja CSS no disponible: " + href)
                return ""
        hojas = await asyncio.gather(*(hoja(href) for href in enlaces[:4]))
        if len(enlaces) > 4:
            avisos.append("Se analizaron las primeras cuatro hojas CSS del mismo origen.")
        return {"html": html, "hojas": hojas, "segundos": segundos, "urlFinal": final,
                "avisosDescarga": sorted(avisos)}
