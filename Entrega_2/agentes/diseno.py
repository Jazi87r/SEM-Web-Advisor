"""Inventario de declaraciones CSS y evaluación de afinidad con un perfil."""
from collections import Counter
from math import dist

from bs4 import BeautifulSoup
import tinycss2
from tinycss2.color3 import parse_color

from difusa import DISENO, inferir


def declaraciones(css, bloque=False):
    if bloque:
        yield from (d for d in tinycss2.parse_declaration_list(css, skip_comments=True, skip_whitespace=True)
                    if d.type == "declaration")
        return
    for regla in tinycss2.parse_rule_list(css, skip_comments=True, skip_whitespace=True):
        if regla.type == "qualified-rule":
            yield from declaraciones(regla.content, True)
        elif regla.type == "at-rule" and regla.content and regla.lower_at_keyword in {"media", "supports", "layer"}:
            yield from declaraciones(regla.content)


def evaluar(html, hojas, regla):
    dom = BeautifulSoup(html, "html.parser")
    bloques = [(tag.get_text(), False) for tag in dom.find_all("style")]
    bloques.extend((css, False) for css in hojas)
    bloques.extend((tag["style"], True) for tag in dom.select("[style]"))
    colores, fuentes = Counter(), Counter()
    for css, inline in bloques:
        for decl in declaraciones(css, inline):
            nombre = decl.lower_name
            if nombre in {"color", "background", "background-color", "border", "border-color"}:
                for token in decl.value:
                    color = parse_color(token)
                    if color and color != "currentColor" and color.alpha > 0:
                        rgb = tuple(round(c * 255) for c in (color.red, color.green, color.blue))
                        colores["#%02X%02X%02X" % rgb] += 1
            elif nombre == "font-family":
                primera = []
                for token in decl.value:
                    if token.type == "literal" and token.value == ",":
                        break
                    primera.append(token)
                familia = tinycss2.serialize(primera).strip().strip("\"'").casefold()
                if familia:
                    fuentes[familia] += 1
    def rgb(hexadecimal):
        return tuple(int(hexadecimal[i:i + 2], 16) for i in (1, 3, 5))
    umbral = regla["umbrales"]
    referentes = [rgb(hexadecimal) for hexadecimal in regla["paleta"]]
    afinidad = sum(n * max(0, 1 - min(dist(rgb(c), ref) for ref in referentes) / umbral["distanciaRGB"])
                   for c, n in colores.items())
    color = 100 * afinidad / max(1, sum(colores.values()))
    permitidas = {f.casefold() for f in regla["tipografias"]}
    fuente = 100 * sum(n for f, n in fuentes.items() if f in permitidas) / max(1, sum(fuentes.values()))
    puntos = inferir(color, fuente, DISENO)
    clase = ("Apropiado" if puntos >= umbral["apropiadoDesde"] else
             "Aceptable" if puntos >= umbral["aceptableDesde"] else "Inadecuado")
    return {"colores": dict(colores), "fuentes": dict(fuentes),
            "afinidadPaleta": round(color, 2), "afinidadTipografica": round(fuente, 2),
            "puntuacion": puntos, "clasificacion": clase}
