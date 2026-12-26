"""Volúmenes como campos de distancias y su paso a malla. Lo usan gato.py y altar.py."""
import math

import bpy
import numpy as np

F = np.float32

bpy.ops.wm.read_factory_settings(use_empty=True)
escena = bpy.context.scene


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


def web(p):
    return np.stack([p[:, 0], p[:, 2], -p[:, 1]], -1)


def suave(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)
