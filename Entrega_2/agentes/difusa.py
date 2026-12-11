"""Inferencia Mamdani con tres términos por entrada y centroide de la salida."""
import numpy as np
import skfuzzy as fuzz

EJE = np.arange(0, 101, dtype=float)
BAJO = fuzz.trapmf(EJE, [0, 0, 25, 50])
MEDIO = fuzz.trimf(EJE, [20, 50, 80])
ALTO = fuzz.trapmf(EJE, [50, 75, 100, 100])
ENTRADAS = (BAJO, MEDIO, ALTO)
SALIDAS = (fuzz.trimf(EJE, [0, 0, 45]), fuzz.trimf(EJE, [25, 52, 80]),
           fuzz.trimf(EJE, [60, 100, 100]))
# Filas y columnas en orden bajo, medio, alto. Cada celda selecciona un consecuente.
DISENO = ((0, 0, 1), (0, 1, 1), (1, 1, 2))
MANTENIMIENTO = ((0, 1, 1), (1, 1, 2), (1, 2, 2))


def inferir(a, b, reglas):
    def grados(x):
        return [float(fuzz.interp_membership(EJE, curva, np.clip(x, 0, 100))) for curva in ENTRADAS]
    ga, gb = grados(a), grados(b)
    agregado = np.zeros_like(EJE)
    for i, grado_a in enumerate(ga):
        for j, grado_b in enumerate(gb):
            disparo = min(grado_a, grado_b)
            agregado = np.fmax(agregado, np.fmin(disparo, SALIDAS[reglas[i][j]]))
    return round(float(fuzz.defuzz(EJE, agregado, "centroid")), 2)


def mantenimiento(segundos, errores):
    valor = inferir(10 * segundos, 2 * errores, MANTENIMIENTO)
    nivel = "Urgente" if valor >= 70 else "Preventivo" if valor >= 40 else "Al día"
    return {"tiempoDescargaHTML": round(segundos, 4), "erroresSintaxis": errores,
            "puntuacionUrgencia": valor, "nivel": nivel}
