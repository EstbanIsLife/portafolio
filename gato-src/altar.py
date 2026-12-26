"""Esculpe el altar de piedra con velas de /altar y lo exporta a GLB.

blender --background --factory-startup --python gato-src/altar.py -- public/modelos/altar.glb

La losa queda a la altura 0: ahí se sienta el gato. En Blender el frente mira hacia -Y.

Nodos: Altar, Velas y Llama0..N (vacíos en la punta de cada mecha).
Atributos: _sombra (oclusión, 0..1); en el altar _marca (1 dentro de la huella tallada);
en las velas _calor (1 junto a la llama).
"""
import math
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comun import *  # noqa: E402,F403

SALIDA = sys.argv[sys.argv.index("--") + 1]


def ruido(p):
    i = np.floor(p)
    f = p - i
    f = f * f * (3 - 2 * f)
    total = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                q = i + v(a, b, c)
                h = np.sin(q @ v(127.1, 311.7, 74.7)) * 43758.547
                w = np.abs(1 - a - f[..., 0]) * np.abs(1 - b - f[..., 1]) * np.abs(1 - c - f[..., 2])
                total = total + (h - np.floor(h)) * w
    return total


def caja(p, c, mitad, r):
    q = np.abs(p - v(*c)) - (v(*mitad) - r)
    return largo(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - r


FRENTE, CENTRO = -0.76, -0.68


def huella(p):
    """Una pata de gato dentro de un aro, tallada en el frente."""
    d = elip(p, (0, FRENTE, CENTRO - 0.08), (0.125, 0.07, 0.095))
    for x, z in ((-0.15, 0.03), (-0.055, 0.115), (0.055, 0.115), (0.15, 0.03)):
        d = np.minimum(d, elip(p, (x, FRENTE, CENTRO + z), (0.04, 0.06, 0.055)))
    aro = np.sqrt(p[..., 0] ** 2 + (p[..., 2] - CENTRO) ** 2) - 0.3
    return np.minimum(d, np.sqrt(aro**2 + (p[..., 1] - FRENTE) ** 2) - 0.028)


def sdf_altar(p):
    d = caja(p, (0, -0.12, -0.13), (1.6, 0.92, 0.13), 0.035)
    d = np.minimum(d, caja(p, (0, -0.1, -0.3), (1.34, 0.78, 0.06), 0.03))
    cuerpo = caja(p, (0, -0.1, -0.68), (1.2, 0.66, 0.42), 0.03)
    # Paneles hundidos a los lados de la huella
    for x in (-0.78, 0.78):
        cuerpo = np.maximum(cuerpo, -caja(p, (x, FRENTE, CENTRO), (0.27, 0.035, 0.25), 0.02))
    d = np.minimum(d, np.maximum(cuerpo, -huella(p)))
    d = np.minimum(d, caja(p, (0, -0.1, -1.0), (1.34, 0.78, 0.06), 0.03))
    d = np.minimum(d, caja(p, (0, -0.12, -1.16), (1.8, 1.08, 0.13), 0.035))
    # Piedra gastada: ondas suaves, poros y golpes en las aristas
    gasto = (ruido(p * 4 + 7) - 0.5) * 0.018 + (ruido(p * 17) - 0.5) * 0.008
    golpes = np.maximum(ruido(p * 6.5 + 31) - 0.66, 0) * 0.13
    llano = suave(np.abs(p[..., 2]), 0.0, 0.05)  # la losa queda pareja donde pisa el gato
    return d + gasto * (0.35 + 0.65 * llano) + golpes * llano


# x, y, base, alto, radio
VELAS = [
    (-1.36, 0.3, 0, 0.66, 0.1), (-1.1, 0.52, 0, 0.42, 0.09),
    (1.4, 0.3, 0, 0.52, 0.1), (1.18, 0.56, 0, 0.32, 0.085),
    (-1.55, -0.86, -1.03, 0.5, 0.11), (-1.3, -1.02, -1.03, 0.27, 0.095),
    (1.56, -0.88, -1.03, 0.38, 0.11), (1.31, -1.03, -1.03, 0.2, 0.09),
]


def sdf_vela(p, x, y, base, alto, r, k):
    q = p - v(x, y, base)
    a = np.arctan2(q[..., 1], q[..., 0])
    z = q[..., 2]
    giro = np.stack([np.cos(a) * 1.7 + k * 5, np.sin(a) * 1.7, z * 1.3], -1)
    chorro = ruido(giro * 1.6)
    # La cera escurre en chorros y se junta abajo
    radio = r * (0.86 + 0.42 * chorro * suave(z, alto, alto * 0.55)) + 0.055 * np.exp(-np.maximum(z, 0) / 0.035) * chorro * 1.6
    d = np.hypot(q[..., 0], q[..., 1]) - radio
    tapa = alto - 0.05 * ruido(giro * 0.9 + 3)
    d = une(np.maximum(d, z - tapa), np.full_like(d, 9), 0.01)
    d = np.maximum(d, -z - 0.01)
    copa = largo((q - v(0, 0, alto + 0.012)) / v(1, 1, 0.75)) - r * 0.62
    mecha = np.maximum(np.hypot(q[..., 0], q[..., 1]) - 0.011, np.abs(z - alto + 0.005) - 0.055)
    return np.minimum(np.maximum(d, -copa) * 0.8, mecha)


altar = objeto("Altar", *mallar(sdf_altar, (-1.9, -1.3, -1.35), (1.9, 1.05, 0.08), 0.0145), 17000)
p = puntos(altar)
luz = oclusion(sdf_altar, p)
# Sombra de contacto del gato y de las velas
arriba = suave(p[:, 2], -0.06, -0.01)
luz *= 1 - 0.72 * arriba * (1 - suave(np.hypot(p[:, 0] / 1.12, p[:, 1] + 0.02), 0.32, 0.78))
for x, y, base, _, r in VELAS:
    junto = 1 - suave(np.hypot(p[:, 0] - x, p[:, 1] - y), r, r * 2)
    luz *= 1 - 0.55 * junto * (np.abs(p[:, 2] - base) < 0.06)
atributo(altar, "_sombra", luz)
atributo(altar, "_marca", 1 - suave(huella(p), -0.004, 0.022))

verts, caras, calor, n = [], [], [], 0
for k, (x, y, base, alto, r) in enumerate(VELAS):
    m = r * 2.1
    o = objeto(f"v{k}", *mallar(lambda q: sdf_vela(q, x, y, base, alto, r, k), (x - m, y - m, base - 0.03), (x + m, y + m, base + alto + 0.08), 0.0085), 1300)
    q = puntos(o)
    verts.append(q)
    c = np.empty(len(o.data.polygons) * 3, int)
    o.data.polygons.foreach_get("vertices", c)
    caras.append(c.reshape(-1, 3) + n)
    n += len(q)
    calor.append(suave(q[:, 2] - base, alto - 0.34, alto))
    bpy.data.objects.remove(o)
    llama = bpy.data.objects.new(f"Llama{k}", None)
    llama.location = (x, y, base + alto + 0.045)
    escena.collection.objects.link(llama)
velas = objeto("Velas", np.concatenate(verts), np.concatenate(caras))
atributo(velas, "_calor", np.concatenate(calor))

for o in (altar, velas):
    print("MALLA", o.name, len(o.data.vertices), "vertices", len(o.data.polygons), "caras")
bpy.ops.export_scene.gltf(
    filepath=SALIDA, export_format="GLB", export_yup=True, export_animations=False,
    export_texcoords=False, export_normals=False, export_materials="NONE", export_attributes=True,
)
