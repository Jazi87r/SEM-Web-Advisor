"""Pruebas de motores con RDFLib y scikit-fuzzy. Ejecutar desde /app."""
import json
from pathlib import Path
import sys
import unittest

BASE = Path(__file__).resolve().parent
sys.path.insert(0, str(BASE.parent))
from semantica import analizar, Ontologia
from diseno import evaluar
from difusa import mantenimiento


class Motores(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.ontologia = Ontologia()
        cls.salud, cls.educacion = json.loads((BASE / "reglas.json").read_text(encoding="utf-8"))

    def test_herencia_y_formatos(self):
        html = (BASE / "paginas/salud.html").read_text(encoding="utf-8")
        r = analizar(html, self.salud, self.ontologia)
        self.assertEqual(r["faltantes"], [])
        self.assertEqual(r["evidencia"]["MedicalOrganization"], ["Hospital"])
        self.assertEqual(r["porFormato"]["RDFa"], ["Physician"])
        self.assertEqual(r["porFormato"]["Open Graph"], ["WebPage"])

    def test_contexto_ajeno_json_roto_y_alt_decorativo(self):
        html = """<script type="application/ld+json">{"@context":"https://otro.example/","@type":"Physician"}</script>
        <script type="application/ld+json">[</script><img alt=""><img>"""
        r = analizar(html, self.salud, self.ontologia)
        self.assertEqual(r["presentes"], [])
        self.assertEqual(r["imagenesSinAlt"], 1)
        self.assertEqual(len(r["avisos"]), 1)

    def test_diseno(self):
        for pagina, regla, clase, puntaje in [
            ("salud", self.salud, "Apropiado", 86.67),
            ("educacion", self.educacion, "Aceptable", 52.33),
            ("incompleta", self.salud, "Inadecuado", 15.00)
        ]:
            with self.subTest(pagina=pagina):
                html = (BASE / ("paginas/" + pagina + ".html")).read_text(encoding="utf-8")
                hojas = [(BASE / "paginas/salud.css").read_text()] if pagina == "salud" else []
                r = evaluar(html, hojas, regla)
                self.assertEqual(r["clasificacion"], clase)
                self.assertAlmostEqual(r["puntuacion"], puntaje, places=2)

    def test_mantenimiento(self):
        self.assertEqual(mantenimiento(0, 0)["nivel"], "Al día")
        self.assertEqual(mantenimiento(5, 25)["nivel"], "Preventivo")
        self.assertEqual(mantenimiento(15, 75)["nivel"], "Urgente")


if __name__ == "__main__":
    unittest.main(verbosity=2)
