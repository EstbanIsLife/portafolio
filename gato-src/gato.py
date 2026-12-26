"""Esculpe el gato realista de la portada y lo exporta a GLB.

blender --background --factory-startup --python gato-src/gato.py -- public/modelos/gato.glb

El cuerpo se define como un campo de distancias (volúmenes fundidos con suavidad),
se convierte en malla y se reduce. El pelo, los ojos y los bigotes los pone la web
(src/components/gato/). En Blender el gato mira hacia -Y.

Hay un solo cuerpo, modelado de pie. Cada vértice sabe además dónde queda sentado
(_sentado): se dobla la malla con un esqueleto y se amolda a la forma sentada
(sdf_cuerpo). Así la web pasa de una pose a la otra sin cambiar de modelo.

Nodos: Cuerpo, Cola, Cabeza (gira desde el cuello), OjoL/OjoR (vacíos, escala = radio), Nariz.
Atributos por vértice: _largo (pelo, 0..1), _piel (0 pelo, 1 piel), _sombra (oclusión).
_mancha: 0 pelo blanco, 1 mancha naranja.
En el cuerpo: _pata (0 torso, 1 pata) y _luz_sentado (oclusión, largo del pelo, 0).
En cuerpo y cola: _sentado (posición sentado, ejes de la web); en el cuerpo, _normal_sentado.
En la cola: _avance (0..1 a lo largo) y _peinado (dirección del pelo, ejes de la web).
"""
import math
import sys

import bpy
import numpy as np

SALIDA = sys.argv[sys.argv.index("--") + 1]
F = np.float32

# ---------------------------------------------------------------- distancias


def v(*a):
    return np.array(a, F)


def largo(p):
    return np.sqrt((p * p).sum(-1))


def rot(p, eje, ang):
    c, s = math.cos(ang), math.sin(ang)
    i, j = {"x": (1, 2), "y": (2, 0), "z": (0, 1)}[eje]
    q = p.copy()
    q[..., i] = c * p[..., i] + s * p[..., j]
    q[..., j] = -s * p[..., i] + c * p[..., j]
    return q


def elip(p, c, r, *giros):
    q = p - v(*c)
    for eje, ang in giros:
        q = rot(q, eje, ang)
    r = v(*r)
    k0 = largo(q / r)
    k1 = largo(q / (r * r))
    return k0 * (k0 - 1) / np.maximum(k1, 1e-6)


def cono(p, a, b, ra, rb):
    a, b = v(*a), v(*b)
    ab = b - a
    t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
    return largo(p - a - t[..., None] * ab) - (ra + (rb - ra) * t)


def une(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * 0.25


def quita(a, b, k):
    return -une(-a, b, k)


def espejo(p):
    q = p.copy()
    q[..., 0] = np.abs(q[..., 0])
    return q


# -------------------------------------------------------------------- cuerpo


def sdf_cuerpo(p):
    p = espejo(p)
    d = elip(p, (0, 0.42, 0.48), (0.53, 0.48, 0.48))  # pelvis
    d = une(d, cono(p, (0, 0.36, 0.62), (0, 0.02, 1.1), 0.46, 0.33), 0.18)  # lomo
    d = une(d, elip(p, (0, -0.01, 0.6), (0.43, 0.3, 0.38)), 0.16)  # panza
    d = une(d, elip(p, (0, -0.09, 1.02), (0.32, 0.27, 0.34), ("x", -0.15)), 0.14)  # pecho
    d = une(d, elip(p, (0.21, -0.02, 0.96), (0.14, 0.2, 0.3), ("x", -0.2)), 0.1)  # hombro
    d = une(d, cono(p, (0, 0.03, 1.18), (0, -0.04, 1.58), 0.29, 0.215), 0.18)  # cuello
    d = une(d, elip(p, (0.44, 0.2, 0.38), (0.22, 0.37, 0.35), ("x", 0.35)), 0.09)  # muslo
    # pata trasera
    d = une(d, cono(p, (0.42, 0.18, 0.1), (0.44, -0.25, 0.075), 0.095, 0.075), 0.06)
    d = une(d, elip(p, (0.445, -0.31, 0.07), (0.095, 0.13, 0.07), ("z", -0.12)), 0.05)
    # pata delantera
    d = une(d, cono(p, (0.18, -0.08, 0.9), (0.155, -0.16, 0.48), 0.14, 0.1), 0.09)
    d = une(d, cono(p, (0.155, -0.16, 0.48), (0.15, -0.2, 0.13), 0.1, 0.078), 0.04)
    d = une(d, elip(p, (0.15, -0.26, 0.075), (0.094, 0.125, 0.075)), 0.05)
    # dedos
    for cx, cy, giro in ((0.15, -0.26, 0.0), (0.455, -0.32, 0.12)):
        for dx, dy in ((-0.054, -0.062), (-0.019, -0.09), (0.019, -0.09), (0.054, -0.062)):
            d = une(d, elip(p, (cx + dx + giro * 0.08, cy + dy, 0.052), (0.028, 0.05, 0.045)), 0.03)
    return np.maximum(d, 0.012 - p[..., 2])


def pelo_cuerpo(p):
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    l = np.interp(z, [0, 0.12, 0.25, 0.6, 0.9, 1.35, 1.7], [0.13, 0.14, 0.28, 0.6, 0.95, 1.0, 0.8])
    lomo = np.clip((y + 0.02) / 0.25, 0, 1) * np.clip((z - 0.15) / 0.2, 0, 1)
    return np.maximum(l, lomo * 0.85)


# ------------------------------------------------------------ cuerpo de pie


def sdf_torso_pie(p):
    d = cono(p, (0, 0.4, 0.75), (0, -0.34, 0.77), 0.34, 0.3)
    d = une(d, elip(p, (0, 0.06, 0.64), (0.37, 0.5, 0.3)), 0.14)  # panza
    d = une(d, elip(p, (0, 0.46, 0.74), (0.35, 0.33, 0.35)), 0.12)  # grupa
    d = une(d, elip(p, (0, -0.4, 0.78), (0.28, 0.27, 0.32)), 0.12)  # pecho
    return une(d, cono(p, (0, -0.4, 0.88), (0, -0.6, 1.1), 0.26, 0.2), 0.16)  # cuello


def sdf_patas_pie(p):
    d = cono(p, (0.17, -0.38, 0.62), (0.165, -0.4, 0.1), 0.13, 0.08)
    d = une(d, elip(p, (0.165, -0.46, 0.074), (0.092, 0.125, 0.074)), 0.05)
    t = elip(p, (0.22, 0.44, 0.56), (0.15, 0.25, 0.28))  # muslo
    t = une(t, cono(p, (0.2, 0.42, 0.42), (0.19, 0.57, 0.27), 0.13, 0.085), 0.08)
    t = une(t, cono(p, (0.19, 0.57, 0.27), (0.185, 0.5, 0.08), 0.085, 0.072), 0.04)
    t = une(t, elip(p, (0.185, 0.43, 0.072), (0.09, 0.13, 0.072)), 0.05)
    d = np.minimum(d, t)
    for cx, cy in ((0.165, -0.46), (0.185, 0.43)):
        for dx, dy in ((-0.054, -0.062), (-0.019, -0.09), (0.019, -0.09), (0.054, -0.062)):
            d = une(d, elip(p, (cx + dx, cy + dy, 0.052), (0.028, 0.05, 0.045)), 0.03)
    return d


def sdf_pie(p):
    p = espejo(p)
    return np.maximum(une(sdf_torso_pie(p), sdf_patas_pie(p), 0.09), 0.012 - p[..., 2])


def peso_pata(p):
    q = espejo(p)
    cerca = np.clip(0.5 + (sdf_torso_pie(q) - sdf_patas_pie(q)) / 0.14, 0, 1)
    return cerca * np.clip((0.68 - p[:, 2]) / 0.25, 0, 1)


def pelo_pie(p):
    y, z = p[:, 1], p[:, 2]
    l = np.interp(z, [0, 0.12, 0.3, 0.45, 0.7, 1.1], [0.13, 0.14, 0.3, 0.6, 0.75, 0.8])
    return l + 0.2 * np.clip((-0.3 - y) / 0.2, 0, 1) * np.clip((z - 0.45) / 0.2, 0, 1)


def mancha_pie(p):
    manto = largo((p - v(0, 0.5, 0.98)) / v(0.7, 0.72, 0.42))
    anca = largo((espejo(p) - v(0.4, 0.5, 0.66)) / v(0.24, 0.3, 0.26))
    return np.clip(0.5 + (1 - np.minimum(manto, anca)) * 1.6, 0, 1)


# -------------------------------------------------------------------- cabeza

CUELLO = (0.0, -0.05, 1.74)
PIE = (0.0, -0.6, 1.04)  # el cuello al caminar (igual en src/components/gato/paseo.ts)
BAJA = 0.2  # la cabeza se modela arriba y se baja al montarla
RADIO_OJO = 0.092
OJO_XZ = (0.122, 2.0)
GIRO_OJO = 0.2  # comisura externa más alta


def oreja(p):
    q = rot(p - v(0.172, -0.05, 2.165), "z", 0.42)
    q = rot(q, "y", 0.3)
    fuera = q.copy()
    fuera[..., 1] /= 0.6
    cuerpo = cono(fuera, (0, 0, 0), (0.0, 0, 0.315), 0.155, 0.01) * 0.62
    dentro = q - v(0.004, -0.066, 0.012)
    dentro[..., 1] /= 0.68
    hueco = cono(dentro, (0, 0, 0.02), (0.0, 0.025, 0.285), 0.127, 0.002) * 0.68
    return cuerpo, hueco


def sdf_craneo(p):
    d = elip(p, (0, -0.12, 2.03), (0.262, 0.285, 0.232))
    d = une(d, elip(p, (0.165, -0.2, 1.925), (0.155, 0.17, 0.14)), 0.08)  # pómulo
    d = une(d, cono(p, (0, -0.18, 1.88), (0, -0.36, 1.845), 0.175, 0.08), 0.08)  # mandíbula
    d = une(d, cono(p, (0, -0.3, 2.055), (0, -0.455, 1.94), 0.098, 0.046), 0.07)  # puente nasal
    d = une(d, elip(p, (0.1, -0.315, 2.1), (0.075, 0.055, 0.035), ("y", -0.3)), 0.06)  # ceja
    d = une(d, elip(p, (0, -0.42, 1.836), (0.042, 0.046, 0.032)), 0.03)  # mentón
    d = une(d, elip(p, (0.047, -0.448, 1.884), (0.064, 0.06, 0.046), ("y", 0.1)), 0.018)  # belfos
    return d


def altura_y(x, z):
    ys = np.linspace(-0.8, 0, 1601, dtype=F)
    d = sdf_craneo(np.stack([np.full_like(ys, x), ys, np.full_like(ys, z)], -1))
    return float(ys[np.argmax(d < 0)])


Y_CARA = altura_y(*OJO_XZ)
OJO = (OJO_XZ[0], Y_CARA + 0.006 + RADIO_OJO, OJO_XZ[1])


def sdf_cabeza(p):
    p = espejo(p)
    d = sdf_craneo(p)
    fuera, hueco = oreja(p)
    d = une(d, fuera, 0.06)
    d = quita(d, hueco, 0.02)
    d = une(d, cono(p, (0, -0.06, 1.95), (0, -0.03, 1.66), 0.17, 0.15), 0.08)  # nuca
    # abertura almendrada del ojo, con lagrimal hacia la nariz
    giro = ("y", -GIRO_OJO)
    abertura = elip(p, (OJO[0], Y_CARA - 0.012, OJO[2]), (0.077, 0.07, 0.057), giro)
    lagrimal = elip(p, (OJO[0] - 0.068, Y_CARA - 0.03, OJO[2] - 0.03), (0.03, 0.05, 0.012), ("y", -0.62))
    d = quita(d, une(abertura, lagrimal, 0.02), 0.014)
    # surco bajo la nariz
    d = quita(d, cono(p, (0, -0.525, 1.905), (0, -0.505, 1.862), 0.007, 0.006), 0.012)
    return d


def pelo_cabeza(p):
    q = espejo(p)
    x, y, z = q[:, 0], q[:, 1], q[:, 2]
    fuera, hueco = oreja(q)
    l = np.full(len(q), 0.25, F)
    l += 0.5 * np.clip((x - 0.17) / 0.12, 0, 1) * np.clip((2.04 - z) / 0.14, 0, 1)  # carrilleras
    l += 0.5 * np.clip((1.87 - z) / 0.1, 0, 1) * np.clip((y + 0.36) / 0.15, 0, 1)  # garganta
    hocico = largo(q - v(0, -0.5, 1.9))
    l *= np.clip((hocico - 0.05) / 0.24, 0.1, 1)
    d_ojo = largo((q - v(OJO[0], Y_CARA, OJO[2])) / v(1.35, 1, 1))
    l *= np.clip((d_ojo - 0.05) / 0.13, 0.03, 1)
    en_oreja = np.clip((z - 2.2) / 0.08, 0, 1)
    l = l * (1 - en_oreja) + 0.13 * en_oreja
    piel = np.clip(1 - np.abs(hueco) / 0.012, 0, 1) * np.clip((z - 2.17) / 0.05, 0, 1)
    parpado = np.clip(1 - (d_ojo - 0.045) / 0.02, 0, 1)
    l *= 1 - 0.75 * piel
    return l, np.maximum(piel, 0), parpado


def mancha_cabeza(p):
    """Cara naranja con una franja blanca que baja de la frente y se abre en el hocico."""
    q = espejo(p)
    franja = cono(q, (0, -0.4, 2.13), (0, -0.44, 1.98), 0.012, 0.062)
    hocico = elip(q, (0, -0.46, 1.875), (0.135, 0.2, 0.098))
    blanco = une(franja, hocico, 0.05)
    garganta = (q[:, 2] - 1.795) + 0.25 * np.clip(q[:, 0] - 0.1, 0, 1)
    return np.clip(0.5 + np.minimum(blanco, garganta) * 9, 0, 1)


def mancha_cuerpo(p):
    """Manto naranja: empieza detrás de los hombros y cubre lomo, grupa y ancas."""
    manto = largo((p - v(0, 0.72, 0.78)) / v(0.95, 0.62, 0.78))
    anca = largo((espejo(p) - v(0.74, 0.3, 0.52)) / v(0.2, 0.42, 0.36))
    return np.clip(0.5 + (1 - np.minimum(manto, anca)) * 1.1, 0, 1)


def sdf_nariz(p):
    p = espejo(p)
    d = elip(p, (0, -0.492, 1.934), (0.034, 0.022, 0.014))
    d = une(d, elip(p, (0.016, -0.494, 1.924), (0.018, 0.02, 0.013)), 0.012)
    d = une(d, elip(p, (0, -0.492, 1.91), (0.01, 0.018, 0.014)), 0.014)
    return quita(d, elip(p, (0.021, -0.514, 1.92), (0.008, 0.012, 0.005), ("y", -0.5)), 0.005)


# -------------------------------------------------- campo -> malla (surface nets)


def mallar(sdf, mini, maxi, paso):
    ejes = [np.arange(a, b, paso, dtype=F) for a, b in zip(mini, maxi)]
    n = tuple(len(e) for e in ejes)
    d = np.empty(n, F)
    for i in range(0, n[0], 24):  # por rebanadas, para no llenar la memoria
        g = np.stack(np.meshgrid(ejes[0][i : i + 24], ejes[1], ejes[2], indexing="ij"), -1)
        d[i : i + 24] = sdf(g)
    dentro = d < 0
    suma = np.zeros((*(k - 1 for k in n), 3), F)
    cuenta = np.zeros(tuple(k - 1 for k in n), F)
    esquinas = [(a, b, c) for a in (0, 1) for b in (0, 1) for c in (0, 1)]
    corte = lambda a, o: a[tuple(slice(o[k], n[k] - 1 + o[k]) for k in range(3))]
    for a in esquinas:
        for k in range(3):
            if a[k]:
                continue
            b = tuple(1 if j == k else a[j] for j in range(3))
            da, db = corte(d, a), corte(d, b)
            cruza = (da < 0) != (db < 0)
            t = np.where(cruza, da / np.where(cruza, da - db, 1), 0)
            for j in range(3):
                suma[..., j] += np.where(cruza, a[j] + (t if j == k else 0), 0)
            cuenta += cruza
    hay = cuenta > 0
    indice = np.full(cuenta.shape, -1, np.int64)
    indice[hay] = np.arange(hay.sum())
    celdas = np.argwhere(hay)
    verts = v(*mini) + (celdas + suma[hay] / cuenta[hay][:, None]) * paso
    caras = []
    for k in range(3):
        i, j = (k + 1) % 3, (k + 2) % 3
        s0 = tuple(slice(0, n[m] - 1) for m in range(3))
        s1 = tuple(slice(1, None) if m == k else slice(0, n[m] - 1) for m in range(3))
        a, b = dentro[s0], dentro[s1]
        for mascara, orden in ((a & ~b, 1), (~a & b, -1)):
            c = np.argwhere(mascara)
            c = c[(c[:, i] > 0) & (c[:, j] > 0)]
            ei, ej = np.eye(3, dtype=int)[i], np.eye(3, dtype=int)[j]
            q = np.stack([indice[tuple((c - o).T)] for o in (ei + ej, ej, 0 * ei, ei)], 1)
            caras.append(q[:, ::orden])
    return verts, np.concatenate(caras)


bpy.ops.wm.read_factory_settings(use_empty=True)
escena = bpy.context.scene


def objeto(nombre, verts, caras, triangulos=None):
    me = bpy.data.meshes.new(nombre)
    me.from_pydata(verts.tolist(), [], caras.tolist())
    me.validate()
    o = bpy.data.objects.new(nombre, me)
    escena.collection.objects.link(o)
    if triangulos:
        bpy.ops.object.select_all(action="DESELECT")
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        m = o.modifiers.new("Reducir", "DECIMATE")
        m.ratio = triangulos / (len(caras) * 2)
        m.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=m.name)
    o.data.polygons.foreach_set("use_smooth", [True] * len(o.data.polygons))
    return o


def puntos(o):
    p = np.empty(len(o.data.vertices) * 3, F)
    o.data.vertices.foreach_get("co", p)
    return p.reshape(-1, 3)


def atributo(o, nombre, valores):
    vector = valores.ndim == 2
    a = o.data.attributes.new(nombre, "FLOAT_VECTOR" if vector else "FLOAT", "POINT")
    a.data.foreach_set("vector" if vector else "value", valores.astype(F).ravel())


def normales(sdf, p, e=0.004):
    g = np.stack([sdf(p + e * v(*k)) - sdf(p - e * v(*k)) for k in np.eye(3)], -1)
    return g / np.maximum(largo(g)[:, None], 1e-6)


def oclusion(sdf, p):
    """Cuánto espacio libre hay delante de cada punto."""
    n = normales(sdf, p)
    s = sum(np.clip(sdf(p + n * r) / r, 0, 1) * w for r, w in ((0.05, 0.3), (0.13, 0.35), (0.28, 0.35)))
    return np.clip(s, 0, 1)


def todo(p):
    return np.minimum(sdf_cuerpo(p), sdf_cabeza(p + v(0, 0, BAJA)))


PASO = 0.011
def todo_pie(p):
    return np.minimum(sdf_pie(p), sdf_cabeza(p + v(0, CUELLO[1] - PIE[1], CUELLO[2] - PIE[2])))


cuerpo = objeto("Cuerpo", *mallar(sdf_pie, (-0.5, -0.95, -0.03), (0.5, 0.95, 1.45), PASO), 8500)
p = puntos(cuerpo)
atributo(cuerpo, "_largo", pelo_pie(p))
atributo(cuerpo, "_piel", np.zeros(len(p), F))
atributo(cuerpo, "_mancha", mancha_pie(p))
atributo(cuerpo, "_pata", peso_pata(p))
atributo(cuerpo, "_sombra", oclusion(todo_pie, p) * np.interp(p[:, 2], [0, 0.35], [0.6, 1]))


# -------------------------------------------------------- el mismo cuerpo, sentado


def web(p):
    return np.stack([p[:, 0], p[:, 2], -p[:, 1]], -1)


def suave(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def doblar_sentado(p):
    """Primera aproximación: mueve la malla de pie con huesos (como esqueleto.ts)."""
    q = web(p).astype(float)
    x, y, z = q.T
    lado = np.where(x > 0, 1.0, -1.0)
    torso = np.array([(0, 0.72, -0.42), (0, 0.78, 0), (0, 0.8, 0.36), (0, 1.04, 0.6)])
    torso_s = np.array([(0, 0.5, -0.4), (0, 0.76, -0.17), (0, 1.08, 0.04), (0, 1.54, 0.05)])
    delante = np.array([(0.16, 0.64, 0.36), (0.168, 0.36, 0.33), (0.165, 0.11, 0.4), (0.165, 0, 0.42)])
    delante_s = np.array([(0.18, 0.88, 0.1), (0.16, 0.48, 0.15), (0.15, 0.13, 0.2), (0.15, 0, 0.24)])
    atras = np.array([(0.19, 0.6, -0.38), (0.2, 0.44, -0.29), (0.19, 0.27, -0.57), (0.185, 0, -0.44)])
    atras_s = np.array([(0.32, 0.44, -0.3), (0.46, 0.46, -0.02), (0.44, 0.12, 0.05), (0.445, 0, 0.28)])

    def hueso(a, b, i):
        d0, d1 = a[i + 1] - a[i], b[i + 1] - b[i]
        d0, d1 = d0 / np.linalg.norm(d0), d1 / np.linalg.norm(d1)
        w, c = np.cross(d0, d1), d0 @ d1
        k = np.array([(0, -w[2], w[1]), (w[2], 0, -w[0]), (-w[1], w[0], 0)])
        giro = np.eye(3) + k + k @ k / (1 + c)
        return lambda m: (m - a[i]) @ giro.T + b[i]

    mezcla = lambda a, b, t: a * (1 - t[:, None]) + b * t[:, None]
    eje = (torso[3] - torso[2]) / np.linalg.norm(torso[3] - torso[2])
    cuello = suave((q - torso[2]) @ eje, -0.06, 0.24)
    t = [hueso(torso, torso_s, i)(q) for i in range(3)]
    tronco = mezcla(mezcla(t[0], t[1], suave(z, -0.3, 0.26)), t[2], cuello)
    m = q * np.stack([lado, lado * 0 + 1, lado * 0 + 1], -1)
    piernas = []
    for a, b in ((delante, delante_s), (atras, atras_s)):
        h = [hueso(a, b, i)(m) for i in range(3)]
        arriba = mezcla(h[1], h[0], suave(y, a[1][1] - 0.08, a[1][1] + 0.08))
        piernas.append(mezcla(h[2], arriba, suave(y, a[2][1] - 0.05, a[2][1] + 0.05)))
    pierna = np.where((z > 0)[:, None], piernas[0], piernas[1])
    pierna[:, 0] *= lado
    w = mezcla(tronco, pierna, peso_pata(p).astype(float))
    return np.stack([w[:, 0], -w[:, 2], w[:, 1]], -1)


def amoldar(o, q, sdf, vueltas=160):
    """Lleva los puntos q a la superficie de sdf, moviendo a los vecinos en conjunto."""
    o.data.calc_loop_triangles()
    tri = np.empty(len(o.data.loop_triangles) * 3, np.int32)
    o.data.loop_triangles.foreach_get("vertices", tri)
    tri = tri.reshape(-1, 3)
    pares = np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]])
    pares = np.concatenate([pares, pares[:, ::-1]])
    grado = np.bincount(pares[:, 0], minlength=len(q))[:, None]

    def vecinos(a):
        suma = np.zeros_like(a)
        np.add.at(suma, pares[:, 0], a[pares[:, 1]])
        return suma / np.maximum(grado, 1)

    def hacia(r):
        a, b, c = (r[tri[:, i]] for i in range(3))
        cara = np.cross(b - a, c - a)
        n = np.zeros_like(r)
        for i in range(3):
            np.add.at(n, tri[:, i], cara)
        return n / np.maximum(np.linalg.norm(n, axis=1)[:, None], 1e-9), cara

    d = np.zeros_like(q)
    for k in range(vueltas):
        r = q + d
        n, _ = hacia(r)
        g = normales(sdf, r.astype(F))
        dist = sdf(r.astype(F))
        # Lo que quedó por dentro mirando a otro lado se deja escondido.
        sirve = (np.sum(n * g, 1) > 0.1) | (dist > 0)
        d -= g * (np.clip(dist, -0.06, 0.06) * sirve)[:, None] * 0.6
        blando = 0.75 * (1 - k / vueltas) ** 1.5
        d = d * (1 - blando) + vecinos(d) * blando
        # Reparte los triángulos sobre la superficie
        r = q + d
        t = vecinos(r) - r
        t -= n * np.sum(t * n, 1)[:, None]
        d += t * 0.25
    # Los pliegues (caras al revés) se guardan bajo la piel y sin pelo.
    r = q + d
    g = normales(sdf, r.astype(F))
    _, cara = hacia(r)
    cara /= np.maximum(np.linalg.norm(cara, axis=1)[:, None], 1e-12)
    reves = np.sum(cara * g[tri].mean(1), 1) < 0.25
    pliegue = np.zeros((len(q), 1))
    pliegue[tri[reves].ravel()] = 1
    fondo = np.maximum(pliegue, vecinos(pliegue) * 0.5)
    print("PLIEGUES", int(reves.sum()), "caras")
    return r - g * fondo * 0.05, 1 - fondo[:, 0], g


sentado, visible, normal = amoldar(cuerpo, doblar_sentado(p), sdf_cuerpo)
sentado = sentado.astype(F)
dist = np.abs(sdf_cuerpo(sentado))
ref, _ = mallar(sdf_cuerpo, (-0.82, -0.55, -0.03), (0.82, 1.0, 2.0), 0.03)
from mathutils import kdtree

arbol = kdtree.KDTree(len(sentado))
for i, c in enumerate(sentado):
    arbol.insert(c.tolist(), i)
arbol.balance()
hueco = np.array([arbol.find(c.tolist())[2] for c in ref])
print("SENTADO fuera de la superficie p95 %.3f max %.3f | sin cubrir p95 %.3f max %.3f en" % (
    np.percentile(dist, 95), dist.max(), np.percentile(hueco, 95), hueco.max()), ref[hueco.argmax()])
atributo(cuerpo, "_sentado", web(sentado))
atributo(cuerpo, "_normal_sentado", web(normal))
luz = oclusion(todo, sentado) * np.interp(sentado[:, 2], [0, 0.35], [0.45, 1])
atributo(cuerpo, "_luz_sentado", np.stack([luz, pelo_cuerpo(sentado) * visible, luz * 0], -1))

cabeza = objeto("Cabeza", *mallar(sdf_cabeza, (-0.45, -0.6, 1.45), (0.45, 0.25, 2.6), 0.0075), 11000)
p = puntos(cabeza)
l, piel, parpado = pelo_cabeza(p)
atributo(cabeza, "_largo", l)
atributo(cabeza, "_piel", piel)
atributo(cabeza, "_mancha", mancha_cabeza(p))
atributo(cabeza, "_sombra", oclusion(sdf_cabeza, p) * (1 - 0.6 * parpado))

nariz = objeto("Nariz", *mallar(sdf_nariz, (-0.06, -0.54, 1.88), (0.06, -0.45, 1.97), 0.002), 900)

for o in (cabeza, nariz):
    q = puntos(o) - v(*CUELLO)
    o.data.vertices.foreach_set("co", q.ravel())
cabeza.location = (CUELLO[0], CUELLO[1], CUELLO[2] - BAJA)
nariz.parent = cabeza

for s, lado in ((1, "L"), (-1, "R")):
    ojo = bpy.data.objects.new(f"Ojo{lado}", None)
    ojo.location = (s * OJO[0], OJO[1] - CUELLO[1], OJO[2] - CUELLO[2])
    ojo.scale = (RADIO_OJO,) * 3
    ojo.parent = cabeza
    escena.collection.objects.link(ojo)

# ---------------------------------------------------------------------- cola
ANILLOS, LADOS = 56, 12


def tubo(control):
    control = np.array(control, float)
    ext = np.vstack([2 * control[0] - control[1], control, 2 * control[-1] - control[-2]])

    def curva(t):
        f = min(t, 0.99999) * (len(control) - 1)
        i, u = int(f), f % 1
        a, b, c, d = ext[i : i + 4]
        return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u**2 + (3 * b - a - 3 * c + d) * u**3)

    ts = np.linspace(0, 1, ANILLOS)
    centro = np.array([curva(t) for t in ts])
    tang = np.gradient(centro, axis=0)
    tang /= np.linalg.norm(tang, axis=1)[:, None]
    verts, avance, peinado = [], [], []
    lado = np.cross(tang[0], (0, 0, 1))
    for i, t in enumerate(ts):
        lado = lado - tang[i] * (lado @ tang[i])
        lado /= np.linalg.norm(lado)
        arriba = np.cross(lado, tang[i])
        r = (0.075 - 0.025 * t) * math.sqrt(max(0, 1 - max(0, (t - 0.94) / 0.06) ** 2)) + 0.0015
        for j in range(LADOS):
            a = j * math.tau / LADOS
            verts.append(centro[i] + r * (math.cos(a) * lado + math.sin(a) * arriba))
            avance.append(t)
            peinado.append(tang[i])
    caras = np.array(
        [(i * LADOS + j, i * LADOS + (j + 1) % LADOS, (i + 1) * LADOS + (j + 1) % LADOS, (i + 1) * LADOS + j)
         for i in range(ANILLOS - 1) for j in range(LADOS)])
    verts, avance, peinado = np.array(verts), np.array(avance), np.array(peinado)
    # Orientación hacia afuera
    a, b, c = (verts[caras[0][k]] for k in range(3))
    if np.cross(b - a, c - a) @ (a - centro[0]) < 0:
        caras = caras[:, ::-1]
    return verts, caras, avance, peinado


# Sentado la enrosca a un lado; al caminar la lleva en alto.
enroscada = tubo([
    (0.0, 0.62, 0.22), (0.22, 0.84, 0.12), (0.55, 0.78, 0.085), (0.84, 0.5, 0.085), (1.0, 0.16, 0.1),
    (1.1, -0.08, 0.2), (1.13, -0.17, 0.4), (1.06, -0.18, 0.58), (0.98, -0.17, 0.68)])[0]
verts, caras, avance, peinado = tubo([
    (0.0, 0.64, 0.84), (0.0, 0.9, 0.92), (0.0, 1.1, 1.1), (0.0, 1.2, 1.36), (0.0, 1.21, 1.62), (0.0, 1.12, 1.84),
    (0.0, 0.98, 1.95)])
cola = objeto("Cola", verts, caras)
atributo(cola, "_largo", np.interp(avance, [0, 0.9, 1], [0.8, 1.0, 0.8]))
atributo(cola, "_piel", np.zeros(len(verts)))
atributo(cola, "_mancha", np.ones(len(verts)))
atributo(cola, "_sombra", np.interp(avance, [0, 0.15], [0.6, 1]))
atributo(cola, "_avance", avance)
atributo(cola, "_peinado", np.stack([peinado[:, 0], peinado[:, 2], -peinado[:, 1]], -1))
atributo(cola, "_sentado", web(enroscada))

for o in escena.objects:
    if o.type == "MESH":
        print("MALLA", o.name, len(o.data.vertices), "vertices", len(o.data.loop_triangles) or len(o.data.polygons), "caras")
print("OJO", OJO)
bpy.ops.export_scene.gltf(
    filepath=SALIDA, export_format="GLB", export_yup=True, export_animations=False,
    export_texcoords=False, export_normals=False, export_materials="NONE", export_attributes=True,
)
