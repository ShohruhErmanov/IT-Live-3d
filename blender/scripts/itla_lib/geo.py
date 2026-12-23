"""Small mesh toolkit: accumulate primitives with metre-true UVs, then emit one named object."""
import contextlib
import math

import bpy
from mathutils import Matrix, Vector

UV_SIZE = {}  # material name -> metres covered by one texture repeat (filled by setup_materials)


_TURN = None  # active half turn, see turned()


@contextlib.contextmanager
def turned(about):
    """Everything placed inside is turned by 180 degrees: (x, y) lands on (about[0] - x, about[1] - y).

    A half turn, unlike a mirror, keeps left and right, so a block still looks as in its photos and its signs stay readable.
    """
    global _TURN
    before, _TURN = _TURN, about
    try:
        yield
    finally:
        _TURN = before


def turn(loc, rot=0.0):
    """Applies the active half turn to a location and a Z rotation in degrees."""
    if _TURN is None:
        return tuple(loc), rot
    return (_TURN[0] - loc[0], _TURN[1] - loc[1], loc[2]), rot + 180


def collection(name, parent=None):
    col = bpy.data.collections.get(name)
    if col is None:
        col = bpy.data.collections.new(name)
        (parent or bpy.context.scene.collection).children.link(col)
    return col


class Mesh:
    """Accumulates faces. Every primitive has outward normals."""

    def __init__(self):
        self.v, self.f, self.m, self.uv, self.s, self.mats = [], [], [], [], [], []

    def _mat(self, name):
        if name not in self.mats:
            self.mats.append(name)
        return self.mats.index(name)

    def face(self, pts, mat, uvs=None, smooth=False):
        pts = [Vector(p) for p in pts]
        if uvs is None:
            n = (pts[1] - pts[0]).cross(pts[2] - pts[0])
            size = UV_SIZE.get(mat, 1.0)
            sx, sy = size if isinstance(size, tuple) else (size, size)
            ax = max(range(3), key=lambda i: abs(n[i]))
            if ax == 2:
                uvs = [((p.x - 0.45) / sx, p.y / sy) for p in pts]
            elif ax == 0:
                uvs = [(math.copysign(1, n.x) * p.y / sx, p.z / sy) for p in pts]
            else:
                uvs = [(-math.copysign(1, n.y) * p.x / sx, p.z / sy) for p in pts]
        i = len(self.v)
        self.v += [tuple(p) for p in pts]
        self.f.append(tuple(range(i, i + len(pts))))
        self.m.append(self._mat(mat))
        self.uv.append(uvs)
        self.s.append(smooth)

    def box(self, a, b, mat, skip=""):
        x0, x1 = sorted((a[0], b[0]))
        y0, y1 = sorted((a[1], b[1]))
        z0, z1 = sorted((a[2], b[2]))
        faces = {
            "b": [(x0, y1, z0), (x1, y1, z0), (x1, y0, z0), (x0, y0, z0)],
            "t": [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)],
            "s": [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)],
            "n": [(x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1)],
            "w": [(x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1)],
            "e": [(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)],
        }
        for k, pts in faces.items():
            if k not in skip:
                self.face(pts, mat)
        return self

    def prism(self, poly, z0, z1, mat, side=None):
        """Vertical extrusion of a convex/concave XY polygon given counter-clockwise."""
        side = side or mat
        area = sum(poly[i][0] * poly[(i + 1) % len(poly)][1] - poly[(i + 1) % len(poly)][0] * poly[i][1] for i in range(len(poly)))
        if area < 0:
            poly = poly[::-1]
        self.face([(x, y, z1) for x, y in poly], mat)
        self.face([(x, y, z0) for x, y in poly[::-1]], mat)
        for i in range(len(poly)):
            a, b = poly[i], poly[(i + 1) % len(poly)]
            self.face([(*a, z0), (*b, z0), (*b, z1), (*a, z1)], side)
        return self

    def tube(self, path, r, mat, n=8, closed=False, caps=True):
        path = [Vector(p) for p in path]
        rings = []
        ref = None
        for i, p in enumerate(path):
            a = path[i - 1] if (i > 0 or closed) else p
            b = path[(i + 1) % len(path)] if (i < len(path) - 1 or closed) else p
            d1, d2 = (p - a), (b - p)
            d1 = d1.normalized() if d1.length > 1e-9 else d2.normalized()
            d2 = d2.normalized() if d2.length > 1e-9 else d1
            t = (d1 + d2).normalized() if (d1 + d2).length > 1e-6 else d1
            if ref is None:
                ref = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
            u = (ref - t * ref.dot(t)).normalized()
            w = t.cross(u)
            ref = u
            k = 1 / max(0.35, math.sqrt(max(0.0, (1 + d1.dot(d2)) / 2)))
            rings.append([p + (u * math.cos(2 * math.pi * j / n) + w * math.sin(2 * math.pi * j / n)) * r * (k if 0 < i < len(path) - 1 else 1) for j in range(n)])
        m = len(rings)
        for i in range(m if closed else m - 1):
            A, B = rings[i], rings[(i + 1) % m]
            for j in range(n):
                k = (j + 1) % n
                self.face([A[j], A[k], B[k], B[j]], mat, uvs=[(j / n, i), ((j + 1) / n, i), ((j + 1) / n, i + 1), (j / n, i + 1)], smooth=True)
        if caps and not closed:
            self.face(rings[0][::-1], mat)
            self.face(rings[-1], mat)
        return self

    def cyl(self, a, b, r, mat, n=16):
        return self.tube([a, b], r, mat, n)

    def lathe(self, center, profile, mat, n=20, smooth=True):
        """profile: [(radius, z)...] from bottom to top."""
        cx, cy, cz = center
        ring = lambda r, z: [(cx + r * math.cos(2 * math.pi * j / n), cy + r * math.sin(2 * math.pi * j / n), cz + z) for j in range(n)]
        for (r0, z0), (r1, z1) in zip(profile, profile[1:]):
            A, B = ring(max(r0, 1e-4), z0), ring(max(r1, 1e-4), z1)
            for j in range(n):
                k = (j + 1) % n
                self.face([A[j], A[k], B[k], B[j]], mat, uvs=[(j / n, z0), ((j + 1) / n, z0), ((j + 1) / n, z1), (j / n, z1)], smooth=smooth)
        return self

    def decal(self, origin, right, w, h, mat, u=(0, 1), v=(0, 1), up=(0, 0, 1)):
        """Quad whose texture reads correctly for a viewer who sees `right` pointing right."""
        o, r, up = Vector(origin), Vector(right).normalized() * w, Vector(up).normalized() * h
        self.face([o, o + r, o + r + up, o + up], mat, uvs=[(u[0], v[0]), (u[1], v[0]), (u[1], v[1]), (u[0], v[1])])
        return self

    def rounded(self, a, b, r, mat, seg=3):
        """Box with rounded vertical-plane outline (XZ), extruded along Y. For pads, seats, screens."""
        x0, y0, z0 = a
        x1, y1, z1 = b
        pts = []
        for cx, cz, s in ((x1 - r, z0 + r, -90), (x1 - r, z1 - r, 0), (x0 + r, z1 - r, 90), (x0 + r, z0 + r, 180)):
            for i in range(seg + 1):
                t = math.radians(s + 90 * i / seg)
                pts.append((cx + r * math.cos(t), cz + r * math.sin(t)))
        self.face([(x, y0, z) for x, z in pts], mat)
        self.face([(x, y1, z) for x, z in pts[::-1]], mat)
        for i in range(len(pts)):
            p, q = pts[i], pts[(i + 1) % len(pts)]
            self.face([(q[0], y0, q[1]), (p[0], y0, p[1]), (p[0], y1, p[1]), (q[0], y1, q[1])], mat, smooth=False)
        return self

    def merge(self, other, matrix=None):
        i = len(self.v)
        self.v += [tuple(matrix @ Vector(p)) if matrix else p for p in other.v]
        remap = [self._mat(n) for n in other.mats]
        self.f += [tuple(k + i for k in f) for f in other.f]
        self.m += [remap[k] for k in other.m]
        self.uv += other.uv
        self.s += other.s
        return self

    def data(self, name):
        me = bpy.data.meshes.new(name)
        me.from_pydata(self.v, [], self.f)
        for n in self.mats:
            me.materials.append(bpy.data.materials[n])
        layer = me.uv_layers.new(name="UVMap")
        flat = [c for face in self.uv for uv in face for c in uv]
        layer.data.foreach_set("uv", flat)
        me.polygons.foreach_set("material_index", self.m)
        me.polygons.foreach_set("use_smooth", self.s)
        import bmesh

        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bmesh.ops.dissolve_degenerate(bm, dist=1e-6, edges=bm.edges)
        bm.to_mesh(me)
        bm.free()
        me.validate()
        me.update()
        return me

    def obj(self, name, col, zone, evidence="estimated", loc=(0, 0, 0), rot=0.0):
        return place(self.data(name), name, col, zone, evidence, loc, rot)


def place(data, name, col, zone, evidence="estimated", loc=(0, 0, 0), rot=0.0):
    ob = bpy.data.objects.new(name, data)
    loc, rot = turn(loc, rot)
    ob.location = loc
    ob.rotation_euler.z = math.radians(rot)
    ob["itla_zone"] = zone
    ob["itla_evidence"] = evidence
    collection(col).objects.link(ob)
    return ob


def trs(loc=(0, 0, 0), rot=0.0):
    return Matrix.Translation(loc) @ Matrix.Rotation(math.radians(rot), 4, "Z")
