"""Furniture and equipment that is visible in the photos. Modelled once, instanced with shared mesh data.

Only photographed rooms are furnished (study room, kitchen, hall, entrance). Nothing is placed in unseen rooms.
Not reproduced on purpose: people, coats, personal bags, rubbish, New Year decorations, third-party book titles.
"""
import math
import random

from itla_lib.geo import Mesh, place, trs, turned
from itla_lib.plan import *  # noqa: F403

TUBE, STEEL = "MAT_Metal_DarkTube", "MAT_Metal_BlackSteel"


def cushion(w, d, h, r, mat, seg=4):
    """Padded cushion lying on z = 0, centred in XY: rounded outline and soft edges."""
    m = Mesh()
    outline = []
    for sx, sy, a0 in ((1, -1, -90), (1, 1, 0), (-1, 1, 90), (-1, -1, 180)):
        for i in range(seg + 1):
            outline.append((sx, sy, math.radians(a0 + 90 * i / seg)))
    def ring(inset, z):
        q = max(0.004, r - inset)
        return [(sx * (w / 2 - r) + q * math.cos(a), sy * (d / 2 - r) + q * math.sin(a), z) for sx, sy, a in outline]
    rings = [ring(i * h, k * h) for i, k in ((0.35, 0.0), (0.08, 0.14), (0.0, 0.45), (0.08, 0.78), (0.32, 0.95), (0.75, 1.0))]
    n = len(outline)
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            m.face([a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]], mat, smooth=True)
    m.face(rings[0][::-1], mat, smooth=True)
    m.face(rings[-1], mat, smooth=True)
    return m


def cantilever_chair():
    """Black leatherette sled-base chair (photos 08, 17, 18, 19, 20). Faces -Y, origin on the floor under the seat."""
    from mathutils import Matrix, Vector

    m, w = Mesh(), 0.215
    m.merge(cushion(0.43, 0.43, 0.055, 0.06, "MAT_Chair_BlackLeather"), trs((0, -0.015, 0.432)))
    back = cushion(0.43, 0.25, 0.042, 0.055, "MAT_Chair_BlackLeather")
    back.v = [(x, y, z + 0.35 * x * x) for x, y, z in back.v]  # slightly hollow towards the sitter
    m.merge(back, Matrix.Translation((0, 0.252, 0.735)) @ Matrix.Rotation(math.radians(84), 4, "X"))
    def bend(pts, r=0.05, k=3):
        out = [pts[0]]
        for a, b, c in zip(pts, pts[1:], pts[2:]):
            a, b, c = Vector(a), Vector(b), Vector(c)
            p, q = b + (a - b).normalized() * r, b + (c - b).normalized() * r
            out += [tuple((1 - t) ** 2 * p + 2 * t * (1 - t) * b + t * t * q) for t in [i / k for i in range(k + 1)]]
        return out + [pts[-1]]
    path = [(-w + 0.02, 0.272, 0.80), (-w + 0.01, 0.235, 0.44), (-w, -0.23, 0.42), (-w, -0.26, 0.0125), (-w, 0.24, 0.0125), (w, 0.24, 0.0125), (w, -0.26, 0.0125), (w, -0.23, 0.42), (w - 0.01, 0.235, 0.44), (w - 0.02, 0.272, 0.80)]
    m.tube(bend(path), 0.0125, TUBE, 8)
    return m


def plastic_chair(mat):
    """Moulded chair: waterfall seat, open arch under a back with rows of small round holes, slim legs (photos 17, 18, 19)."""
    m, th = Mesh(), 0.012

    def shell(p, q, nx, ny):
        """Closed thin shell between the surfaces p(i, j) and q(i, j); p faces the sitter."""
        for i in range(ny):
            for j in range(nx):
                m.face([p(i, j), p(i, j + 1), p(i + 1, j + 1), p(i + 1, j)], mat, smooth=True)
                m.face([q(i + 1, j), q(i + 1, j + 1), q(i, j + 1), q(i, j)], mat, smooth=True)
        for j in range(nx):
            m.face([p(0, j + 1), p(0, j), q(0, j), q(0, j + 1)], mat, smooth=True)
            m.face([p(ny, j), p(ny, j + 1), q(ny, j + 1), q(ny, j)], mat, smooth=True)
        for i in range(ny):
            m.face([p(i, 0), p(i + 1, 0), q(i + 1, 0), q(i, 0)], mat, smooth=True)
            m.face([p(i + 1, nx), p(i, nx), q(i, nx), q(i + 1, nx)], mat, smooth=True)

    prof = [(-0.245, 0.405), (-0.235, 0.435), (-0.205, 0.452), (-0.12, 0.449), (0.0, 0.440), (0.12, 0.441), (0.20, 0.456), (0.225, 0.480)]
    def seat(off):
        def at(i, j):
            y, z = prof[i]
            s = j / 8 * 2 - 1
            hw = 0.205 + 0.015 * math.sin(math.pi * i / 7) - (0.02 if i == 0 else 0)
            return (s * hw, y, z + 0.010 * s * s - off)
        return at
    shell(seat(0), seat(th), 8, 7)

    def back_at(s, t, off=0.0):
        hw = 0.215 - 0.045 * t ** 3
        return (s * hw, 0.215 + 0.085 * t - 0.035 * s * s * (0.4 + 0.6 * t) + off, 0.470 + 0.355 * t)
    lower = lambda s: 0.36 * math.sqrt(max(0.0, 1 - (s / 0.74) ** 2))
    upper = lambda s: 1 - 0.20 * abs(s) ** 3.5
    nx, ny = 16, 6
    def back(off):
        def at(i, j):
            s = j / nx * 2 - 1
            a, b = lower(s), upper(s)
            return back_at(s, a + (b - a) * i / ny, off)
        return at
    shell(back(0), back(th), nx, ny)
    for r in range(9):  # holes: 9 mm dots, dark on both faces
        t = 0.44 + 0.057 * r
        for c in range(9):
            s = (c - 4) * 0.2
            if t > upper(s) - 0.07 or t < lower(s) + 0.07 or abs(s) > 0.85:
                continue
            for off, flip in ((-0.0009, False), (th + 0.0009, True)):
                ring = [back_at(s + 0.0225 * math.cos(k * math.pi / 3), t + 0.0128 * math.sin(k * math.pi / 3), off) for k in range(6)]
                m.face(ring[::-1] if flip else ring, "MAT_Trim_Black", uvs=[(0, 0)] * 6)
    for sx in (-1, 1):
        for y0, y1, z0 in ((-0.20, -0.245, 0.444), (0.19, 0.275, 0.462)):
            top, foot = (sx * 0.185, y0, z0), (sx * 0.225, y1, 0.0)
            ring = lambda p, r: [(p[0] + r * math.cos(k * math.pi / 4), p[1] + r * math.sin(k * math.pi / 4), p[2]) for k in range(8)]
            a, b = ring(foot, 0.010), ring(top, 0.019)
            for k in range(8):
                m.face([a[k], a[(k + 1) % 8], b[(k + 1) % 8], b[k]], mat, smooth=True)
            m.face(a[::-1], mat)
    return m


def table(w=0.60, l=1.30, h=0.75):
    """White gloss desk on black square-tube frames with a modesty panel; length along Y."""
    m = Mesh()
    m.box((-w / 2, -l / 2, h - 0.025), (w / 2, l / 2, h), "MAT_Table_WhiteGloss")
    t = 0.04
    for y in (-l / 2 + 0.10, l / 2 - 0.10):
        for x in (-w / 2 + 0.03, w / 2 - 0.03):
            m.box((x - t / 2, y - t / 2, 0), (x + t / 2, y + t / 2, h - 0.025), STEEL)
        for z in (0.0, h - 0.025 - t):
            m.box((-w / 2 + 0.05, y - t / 2, z), (w / 2 - 0.05, y + t / 2, z + t), STEEL)
    m.box((w / 2 - 0.10, -l / 2 + 0.13, h - 0.31), (w / 2 - 0.082, l / 2 - 0.13, h - 0.03), "MAT_Table_WhiteGloss")
    return m


def laptop(open_=True):
    m = Mesh()
    m.box((-0.165, -0.115, 0), (0.165, 0.115, 0.012), "MAT_Laptop_Grey")
    if open_:
        m.box((-0.145, -0.03, 0.012), (0.145, 0.09, 0.0135), "MAT_Plastic_Black")
        a = math.radians(108)
        c, s = math.cos(a), math.sin(a)
        q = lambda x, u, d: (x, 0.115 - c * u + s * d, 0.012 + s * u + c * d)
        for d, mat, i in ((0, "MAT_Screen_Off", 0.008), (0.006, "MAT_Laptop_Grey", 0)):
            f = [q(-0.165 + i, i, d), q(0.165 - i, i, d), q(0.165 - i, 0.22 - i, d), q(-0.165 + i, 0.22 - i, d)]
            m.face(f if d == 0 else f[::-1], mat)
        m.face([q(-0.165, 0, 0.0005), q(0.165, 0, 0.0005), q(0.165, 0.22, 0.0005), q(-0.165, 0.22, 0.0005)], "MAT_Laptop_Grey")
    return m


def flower_pot(mat_flower, seed):
    r = random.Random(seed)
    m = Mesh()
    m.lathe((0, 0, 0), [(0, 0), (0.038, 0), (0.05, 0.085), (0.044, 0.085), (0.04, 0.07), (0, 0.07)], "MAT_Plastic_White", 16)
    for _ in range(46):
        a, e, l = r.uniform(0, 6.28), r.uniform(0.5, 1.5), r.uniform(0.07, 0.16)
        p = (math.cos(a) * math.cos(e) * l, math.sin(a) * math.cos(e) * l, 0.07 + math.sin(e) * l)
        s, mt = r.uniform(0.012, 0.022), mat_flower if l > 0.115 else "MAT_Leaf_Green"
        tx, ty = -math.sin(a) * s, math.cos(a) * s
        m.face([(p[0] - tx, p[1] - ty, p[2]), (p[0], p[1], p[2] - s), (p[0] + tx, p[1] + ty, p[2]), (p[0], p[1], p[2] + s)], mt, uvs=[(0, 0)] * 4)
        m.face([(p[0] - s, p[1], p[2] + s * 0.3), (p[0], p[1] - s, p[2]), (p[0] + s, p[1], p[2] - s * 0.3), (p[0], p[1] + s, p[2])], mt, uvs=[(0, 0)] * 4)
    return m


def leafy_plant(h=0.75, n=46, seed=1, pot_r=0.15, pot_h=0.30):
    """Umbrella papyrus / small palm in the white leaf-pattern pot (photos 09, 12)."""
    r = random.Random(seed)
    m = Mesh()
    m.lathe((0, 0, 0), [(0, 0), (pot_r * 0.82, 0), (pot_r, pot_h), (pot_r * 0.93, pot_h), (pot_r * 0.9, pot_h * 0.85), (0, pot_h * 0.85)], "MAT_Plastic_White", 24)
    for k in range(9):  # pierced leaf pattern as shallow dark lozenges
        for j in range(3):
            a = 2 * math.pi * (k + 0.5 * (j % 2)) / 9
            z = pot_h * (0.22 + 0.27 * j)
            rr = pot_r * (0.82 + 0.18 * z / pot_h) + 0.002
            c = lambda da, dz: (math.cos(a + da) * (rr + 0.18 * pot_r * dz / pot_h), math.sin(a + da) * (rr + 0.18 * pot_r * dz / pot_h), z + dz)
            m.face([c(0, -0.04), c(0.17, 0), c(0, 0.04), c(-0.17, 0)], "MAT_Trim_Black", uvs=[(0, 0)] * 4)
    for i in range(n):
        a, lean = r.uniform(0, 6.28), r.uniform(0.02, 0.24)
        top = (math.cos(a) * lean, math.sin(a) * lean, pot_h * 0.85 + h * r.uniform(0.45, 1.0))
        m.tube([(math.cos(a) * 0.04, math.sin(a) * 0.04, pot_h * 0.8), (top[0] * 0.6, top[1] * 0.6, top[2] * 0.7), top], 0.003, "MAT_Leaf_Green", 4, caps=False)
        for j in range(8):
            b = j * 0.785 + r.uniform(-0.2, 0.2)
            l = r.uniform(0.09, 0.17)
            d = (math.cos(b), math.sin(b))
            e = (top[0] + d[0] * l, top[1] + d[1] * l, top[2] - l * r.uniform(0.1, 0.5))
            w = 0.006
            m.face([(top[0] - d[1] * w, top[1] + d[0] * w, top[2]), (top[0] + d[1] * w, top[1] - d[0] * w, top[2]), e], "MAT_Leaf_Green", uvs=[(0, 0)] * 3)
    return m


def curtain(length, height, seed):
    r = random.Random(seed)
    m = Mesh()
    n = max(12, int(length / 0.028))
    ph = [r.uniform(0, 6.28) for _ in range(3)]
    def pt(i, k):
        x = length * i / n
        a = 0.045 * math.sin(x * 2 * math.pi / 0.17 + ph[0] + 0.5 * math.sin(x * 2.1 + ph[1])) + 0.015 * math.sin(x * 2 * math.pi / 0.41 + ph[2])
        return (x, a * (0.65 + 0.35 * (1 - k)), height * k)
    for i in range(n):
        for k in range(3):
            m.face([pt(i, k / 3), pt(i + 1, k / 3), pt(i + 1, (k + 1) / 3), pt(i, (k + 1) / 3)], "MAT_Curtain_Burgundy", smooth=True)
    return m


def shelf():
    """Five-tier black frame shelf with white boards, books and two flower pots (photo 18). Front faces -Y."""
    m = Mesh()
    W, D, H = 0.78, 0.30, 1.90
    for x in (-W / 2, W / 2 - 0.025):
        for y in (-D / 2, D / 2 - 0.025):
            m.box((x, y, 0), (x + 0.025, y + 0.025, H), STEEL)
    r = random.Random(4)
    for i, z in enumerate((0.22, 0.62, 1.04, 1.46, H)):
        m.box((-W / 2, -D / 2, z - 0.022), (W / 2, D / 2, z), "MAT_Table_WhiteGloss")
        if i in (1, 2, 3):
            for x in ((0.12, 0.26) if i == 1 else (-0.27, 0.28) if i == 2 else (-0.2, 0.25)):
                zz = z
                for _ in range(2 if i == 3 else 5):
                    t = r.uniform(0.012, 0.028)
                    dx = r.uniform(-0.01, 0.01)
                    m.box((x - 0.075 + dx, -0.10, zz), (x + 0.075 + dx, 0.10, zz + t), "MAT_Paper")
                    zz += t
        if i == 2:
            for x, w, mat in ((-0.09, 0.13, "MAT_Book_Purple"), (0.03, 0.11, "MAT_Paper"), (0.15, 0.13, "MAT_Flower_Yellow")):
                m.box((x - w / 2, 0.0, z), (x + w / 2, 0.02, z + 0.2), mat)
    m.merge(flower_pot("MAT_Brand_White", 3), trs((-0.18, 0, H)))
    m.merge(flower_pot("MAT_Flower_Yellow", 9), trs((0.18, 0, H)))
    return m


def split_ac():
    m = Mesh()
    m.rounded((-0.40, 0, 0), (0.40, 0.20, 0.28), 0.035, "MAT_Plastic_White")
    m.box((-0.36, -0.004, 0.03), (0.36, 0.0, 0.055), "MAT_Laptop_Grey")
    return m


def water_cooler():
    m = Mesh()
    m.box((-0.15, -0.16, 0), (0.15, 0.16, 0.92), "MAT_Plastic_Black")
    m.box((-0.10, -0.165, 0.60), (0.10, -0.16, 0.80), "MAT_Screen_Off")
    bottle(m, (0, 0, 0.92), 0.135, 0.38)
    return m


def bottle(m, at, r=0.135, h=0.40):
    m.lathe(at, [(0, 0), (r, 0.0), (r, h * 0.30), (r * 0.93, h * 0.34), (r, h * 0.38), (r, h * 0.72), (r * 0.45, h * 0.88), (r * 0.22, h * 0.90), (r * 0.22, h), (0, h)], "MAT_Water_Blue", 20)


def coat_rack():
    m = Mesh()
    m.cyl((0, 0, 0.02), (0, 0, 1.78), 0.016, "MAT_Metal_Chrome", 10)
    m.lathe((0, 0, 0), [(0, 0), (0.17, 0), (0.17, 0.015), (0.03, 0.03), (0, 0.03)], "MAT_Metal_Chrome", 20)
    for i in range(4):
        a = math.pi / 4 + i * math.pi / 2
        c, s = math.cos(a), math.sin(a)
        for z in (1.70, 1.45):
            m.tube([(0, 0, z - 0.06), (c * 0.09, s * 0.09, z), (c * 0.14, s * 0.14, z + 0.09)], 0.008, "MAT_Metal_Chrome", 6)
    return m


def outlet(m, w, s, z, black=True):
    w.box(m, (s - 0.04, s + 0.04), (-0.014, 0), (z - 0.04, z + 0.04), "MAT_Plastic_Black" if black else "MAT_Plastic_White")


def study_room():
    from create_architecture import Wall

    z, col = "study-room", "COL_Furniture"
    x0, y0, x1, y1 = STUDY["x0"], STUDY["y0"], STUDY["x1"], STUDY["y1"]
    at = lambda x, y, h=0.0: (x0 + x, y0 + y, F + h)
    t = table().data("ME_Table_White")
    for name, cx, ys in (("West", 1.90, (1.95, 3.25, 4.55)), ("East", 3.98, (1.42, 2.72, 4.02))):
        for i, y in enumerate(ys):
            for j, dx in enumerate((-0.302, 0.302)):
                place(t, f"GEO_Table_{name}_{i + 1}{'ab'[j]}", col, z, loc=at(cx + dx, y), rot=180 * j)
    black = cantilever_chair().data("ME_Chair_Cantilever")
    kind = {"b": black, "r": plastic_chair("MAT_Plastic_Red").data("ME_Chair_Plastic_Red"), "y": plastic_chair("MAT_Plastic_Yellow").data("ME_Chair_Plastic_Yellow"), "k": plastic_chair("MAT_Plastic_Black").data("ME_Chair_Plastic_Black")}
    r = random.Random(11)
    # (x, y, facing, type): counts and colours follow photos 17, 19 and 20; exact offsets are estimated
    rows = [(1.02, y, 90, "b") for y in (1.55, 2.20, 2.92, 3.62, 4.35, 5.00)]
    rows += [(2.76, y, -90, k) for y, k in ((1.30, "r"), (1.86, "b"), (2.42, "b"), (2.98, "b"), (3.55, "b"), (4.25, "k"))]
    rows += [(3.13, y, 90, k) for y, k in ((1.15, "r"), (1.72, "r"), (2.35, "r"), (3.00, "k"), (3.70, "k"))]
    rows += [(4.86, y, -90, "b") for y in (1.05, 1.75, 2.45, 3.15, 3.85)]
    rows += [(1.80, 0.98, 180, "b"), (3.72, 0.50, 180, "y"), (4.28, 0.44, 180, "b"), (3.86, 4.96, 0, "y")]
    for i, (x, y, a, k) in enumerate(rows):
        place(kind[k], f"GEO_Chair_{i + 1:02d}", col, z, loc=at(x + r.uniform(-0.03, 0.03), y + r.uniform(-0.03, 0.03)), rot=a + r.uniform(-9, 9))
    lap, shut = laptop().data("ME_Laptop_Open"), laptop(False).data("ME_Laptop_Closed")
    for n, d, x, y, a in (("A", lap, 1.72, 1.66, 200), ("B", lap, 1.70, 4.90, 90), ("C", lap, 4.12, 2.05, -80), ("D", shut, 4.10, 4.40, 12)):
        place(d, f"GEO_Laptop_{n}", "COL_Electronics", z, loc=at(x, y, 0.75), rot=a)
    m = Mesh()  # keyboard, mouse, mouse mat, headphones (photo 17)
    m.box((-0.17, -0.055, 0), (0.17, 0.055, 0.02), "MAT_Plastic_Black")
    for i in range(14):
        for j in range(4):
            m.box((-0.16 + i * 0.023, -0.048 + j * 0.024, 0.02), (-0.142 + i * 0.023, -0.030 + j * 0.024, 0.027), "MAT_Laptop_Grey")
    m.box((0.22, -0.12, 0), (0.48, 0.12, 0.003), "MAT_Screen_Off")
    m.rounded((0.312, -0.05, 0.003), (0.368, 0.05, 0.032), 0.012, "MAT_Plastic_Black", 5)
    m.obj("GEO_Keyboard_Mouse", "COL_Electronics", z, loc=at(1.80, 1.46, 0.75), rot=185)

    cur = [(0.72, 2.45), (3.42, 2.10)]
    for i, (x, l) in enumerate(cur):
        curtain(l, 2.92, i).obj(f"GEO_Curtain_{i + 1}", "COL_Decoration", z, loc=at(x, y1 - y0 - 0.22, 0.05))
    shelf().obj("GEO_Shelf_Books", col, z, loc=at(x1 - x0 - 0.20, y1 - y0 - 0.33 + 0.02), rot=-90 + 180 + 180)
    pots = [flower_pot(m_, s).data(f"ME_FlowerPot_{i}") for i, (m_, s) in enumerate((("MAT_Boiler_Red", 1), ("MAT_Boiler_Red", 2), ("MAT_Flower_Yellow", 5)))]
    for d, y in zip(pots, (2.15, 2.68, 3.20)):
        place(d, f"GEO_SillPot_{y:.2f}", "COL_Decoration", z, loc=at(0.07, y, 0.95))
    split_ac().obj("GEO_AirConditioner", "COL_Electronics", z, loc=at(0.205, 0.62, 2.60), rot=90)
    water_cooler().obj("GEO_WaterCooler", col, z, loc=at(0.28, 0.21), rot=180)
    coat_rack().obj("GEO_CoatRack", "COL_Decoration", z, loc=at(0.72, 0.24))
    m = Mesh()
    m.box((0, 0, 0.12), (0.17, 1.15, 0.72), "MAT_Plastic_White")
    for i in range(5):
        m.box((0.17, 0.05 + i * 0.22, 0.16), (0.173, 0.24 + i * 0.22, 0.68), "MAT_Table_WhiteGloss")
    m.obj("GEO_RadiatorCover", col, z, loc=at(0.0, 3.88))
    m = Mesh()
    e = Wall("y", x1, y1, "w")
    for s, h, b in ((1.55, 0.55, False), (3.1, 0.55, False), (4.55, 0.55, True), (4.62, 1.30, False)):
        outlet(m, e, s, h, b)
    s = Wall("x", y0, x1, "n")
    outlet(m, s, 4.3, 2.18)
    outlet(m, s, 5.55, 0.72)
    m.decal((x1 - 0.18, y1 - 0.903, F + 1.45), (1, 0, 0), 0.16, 0.22, "MAT_Brand_White")
    m.obj("GEO_Study_OutletsNotice", "COL_Electronics", z)


def kitchen():
    """Positions were measured in photo 08 with the camera solved from the kitchen's own floor tiles (analyze_references.py)."""
    z, col = "kitchen", "COL_Furniture"
    x0, x1, y0, y1 = (KITCHEN[k] for k in ("x0", "x1", "y0", "y1"))
    at = lambda x, y, h=0.0: (x0 + x, y0 + y, F + h)
    D, L = y1 - y0, x1 - x0
    m = Mesh()  # narrow breakfast counter along the north wall
    c0, c1, cd = 0.98, 3.06, 0.30
    m.box(at(c0, D - cd, 0.74), at(c1, D, 0.77), "MAT_Wood_WalnutTop")
    for x in (c0 + 0.05, c1 - 0.08):
        m.box(at(x, D - cd + 0.03, 0), at(x + 0.03, D - cd + 0.06, 0.74), STEEL)
        m.box(at(x, D - 0.04, 0), at(x + 0.03, D - 0.01, 0.74), STEEL)
    m.obj("GEO_Kitchen_Counter", col, z)
    ch = cantilever_chair().data("ME_Chair_Kitchen")
    for i, x in enumerate((1.06, 1.55, 2.08, 2.64)):
        place(ch, f"GEO_Kitchen_Chair_{i + 1}", col, z, loc=at(x, D - 0.30), rot=180)
    m = Mesh()  # sink unit on short legs, standing between counter and cabinet
    s0, s1, sd = 3.12, 3.72, 0.61
    m.box(at(s0, D - sd + 0.03, 0.12), at(s1, D - 0.02, 0.84), "MAT_Plastic_White")
    for x in (s0 + 0.04, s1 - 0.07):
        for y in (D - sd + 0.06, D - 0.08):
            m.box(at(x, y, 0), at(x + 0.03, y + 0.03, 0.12), "MAT_Metal_Chrome")
    m.box(at(s0 - 0.01, D - sd, 0.84), at(s1 + 0.01, D, 0.87), "MAT_Metal_Chrome")
    m.box(at(s0 + 0.09, D - sd + 0.09, 0.872), at(s1 - 0.09, D - 0.14, 0.873), "MAT_Laptop_Grey")
    p = at(s0 + 0.20, D - 0.08, 0.87)
    m.tube([(p[0] + 0.05 * (1 - math.cos(t)), p[1] - 0.15 + 0.15 * math.cos(t), p[2] + 0.13 + 0.12 * math.sin(t)) for t in [0] + [i * math.pi / 8 for i in range(9)]], 0.012, "MAT_Plastic_Black", 8)
    m.cyl(p, (p[0], p[1], p[2] + 0.13), 0.014, "MAT_Metal_Chrome", 10)
    m.cyl((p[0] + 0.10, p[1] - 0.30, p[2] + 0.06), (p[0] + 0.10, p[1] - 0.30, p[2] + 0.13), 0.016, "MAT_Metal_Chrome", 10)
    m.obj("GEO_Kitchen_Sink", col, z)
    m = Mesh()  # walnut cabinet: closed half on the left, open bay for the bottles on the right
    f, yd = L - 0.42, 0.87  # front plane, right edge of the closed half
    m.box(at(f - 0.02, 0.25, 0.87), at(L, D - 0.16, 0.90), "MAT_Wood_WalnutTop")
    m.box(at(f, yd, 0.04), at(L - 0.01, D - 0.18, 0.87), "MAT_Wood_WalnutTop")
    m.box(at(f, 0.27, 0.04), at(L - 0.01, 0.29, 0.87), "MAT_Wood_WalnutTop")
    m.box(at(L - 0.03, 0.29, 0.62), at(L - 0.01, yd, 0.87), "MAT_Wood_WalnutTop")
    m.box(at(f - 0.003, yd + 0.01, 0.70), at(f, D - 0.19, 0.704), "MAT_Trim_Black")
    m.box(at(f - 0.02, yd + 0.055, 0.34), at(f - 0.01, yd + 0.067, 0.58), "MAT_Metal_Chrome")
    m.box(at(f - 0.02, yd + 0.12, 0.775), at(f - 0.01, yd + 0.27, 0.787), "MAT_Metal_Chrome")
    m.box(at(L - 0.32, 0.40, 0.90), at(L - 0.08, 0.70, 0.908), "MAT_Trim_Black")  # tray with cups
    for x, y in ((L - 0.25, 0.47), (L - 0.25, 0.55), (L - 0.25, 0.63), (L - 0.15, 0.51), (L - 0.15, 0.59)):
        m.lathe(at(x, y, 0.908), [(0, 0), (0.024, 0), (0.030, 0.07), (0.026, 0.07), (0.022, 0.01), (0, 0.01)], "MAT_Brand_White", 12)
    m.obj("GEO_Kitchen_Cabinet", col, z)
    m = Mesh()
    for x, y in ((4.05, 0.70), (4.40, 0.44), (4.10, 0.38), (3.80, 0.42), (4.46, 0.71), (3.33, 0.33)):
        bottle(m, at(x, y))
    m.obj("GEO_Kitchen_WaterBottles", col, z)
    # boiler group on the south wall, behind the pipe casing
    m = Mesh()
    W, R = "MAT_Plastic_White", "MAT_Boiler_Red"
    bx, tx, ty = 2.73, 2.46, 0.265  # boiler front side, expansion tank axis
    m.rounded((x0 + bx, y0 + 0.02, F + 1.90), (x0 + bx + 0.44, y0 + 0.48, F + 2.92), 0.012, W)
    m.box(at(bx - 0.002, 0.415, 1.905), at(bx + 0.442, 0.42, 2.915), "MAT_Laptop_Grey")  # joint of the front cover
    m.tube([at(bx + 0.22, 0.25, 2.92), at(bx + 0.22, 0.25, 3.00), at(bx + 0.22, 0.20, 3.08), at(bx + 0.22, 0.0, 3.10)], 0.055, W, 14)
    m.decal(at(bx - 0.003, 0.34, 2.13), (0, -1, 0), 0.10, 0.17, "MAT_Brand_White")
    m.decal(at(bx - 0.004, 0.335, 2.265), (0, -1, 0), 0.09, 0.025, "MAT_Water_Blue")
    for i, c in enumerate(("MAT_Boiler_Red", "MAT_Plastic_Yellow", "MAT_Flower_Yellow", "MAT_Leaf_Green")):
        m.decal(at(bx - 0.004, 0.33, 2.155 + 0.022 * i), (0, -1, 0), 0.05 - 0.008 * i, 0.014, c)
    m.lathe(at(tx, ty, 1.66), [(0, 0), (0.09, 0.008), (0.135, 0.03), (0.152, 0.06), (0.155, 0.10), (0.155, 0.215), (0.159, 0.22), (0.159, 0.23), (0.155, 0.235), (0.155, 0.35), (0.145, 0.40), (0.11, 0.435), (0.05, 0.45), (0, 0.452)], R, 32)
    m.lathe(at(tx, ty, 2.10), [(0, 0), (0.04, 0), (0.036, 0.03), (0, 0.035)], "MAT_Plastic_Black", 14)
    m.lathe(at(tx, ty, 1.625), [(0, 0), (0.05, 0), (0.05, 0.03), (0, 0.03)], "MAT_Metal_Chrome", 16)
    m.tube([at(tx, ty, 1.63), at(tx, ty, 1.44), at(tx + 0.03, ty - 0.05, 1.36), at(tx + 0.03, ty - 0.05, 0.60)], 0.024, W, 12)
    m.tube([at(tx + 0.02, ty - 0.03, 0.72), at(tx + 0.02, ty - 0.03, 0.16), at(tx + 0.02, ty - 0.14, 0.09), at(tx + 0.02, 0.0, 0.09)], 0.034, W, 12)
    m.tube([at(tx - 0.10, 0.10, 1.90), at(tx - 0.10, 0.10, 0.20), at(tx - 0.10, 0.0, 0.16)], 0.022, W, 10)
    m.tube([at(tx + 0.13, ty + 0.03, 0.62), at(tx + 0.13, ty + 0.03, 0.24), at(tx + 0.13, 0.0, 0.18)], 0.022, W, 10)
    m.tube([at(bx + 0.10, 0.22, 1.90), at(bx + 0.10, 0.22, 1.50), at(tx + 0.03, ty - 0.05, 1.42)], 0.018, W, 10)
    q = lambda h: at(tx + 0.03, ty - 0.05, h)
    for h, k, mat, rr in ((1.12, 0.05, "MAT_Metal_Chrome", 0.030), (1.06, 0.03, "MAT_Plastic_Black", 0.040), (0.96, 0.10, R, 0.036), (0.80, 0.03, "MAT_Plastic_Black", 0.044), (0.70, 0.05, "MAT_Brass", 0.036), (0.60, 0.05, W, 0.040), (0.38, 0.05, W, 0.044)):
        m.cyl(q(h - k), q(h + k), rr, mat, 14)
    m.cyl(at(tx + 0.03, ty - 0.03, 0.94), at(tx + 0.03, ty + 0.10, 0.94), 0.052, R, 18)  # circulation pump
    m.cyl(at(tx + 0.03, ty + 0.10, 0.94), at(tx + 0.03, ty + 0.17, 0.94), 0.058, "MAT_Plastic_Black", 18)
    m.cyl(at(tx + 0.03, ty - 0.02, 0.70), at(tx + 0.03, ty + 0.05, 0.75), 0.022, "MAT_Brass", 10)  # strainer
    for h in (1.40, 1.20):
        m.cyl(at(tx - 0.02, ty - 0.03, h), at(tx - 0.02, ty + 0.05, h), 0.014, "MAT_Metal_Chrome", 8)
        m.box(at(tx - 0.03, ty + 0.05, h - 0.02), at(tx - 0.01, ty + 0.065, h + 0.02), R)
    for h in (0.34, 0.26):
        m.cyl(at(tx + 0.05, ty + 0.02, h), at(tx + 0.05, ty + 0.10, h), 0.030, "MAT_Metal_Chrome", 12)
    m.tube([at(tx - 0.03, ty - 0.10, 1.36), at(tx - 0.05, ty - 0.13, 1.05), at(tx - 0.05, ty - 0.02, 0.70), at(tx, ty + 0.10, 0.46)], 0.006, "MAT_Plastic_Black", 6)
    m.tube([at(tx + 0.02, ty + 0.12, 1.63), at(tx, ty + 0.13, 1.35), at(tx, ty + 0.03, 1.16)], 0.004, W, 6)
    m.obj("GEO_Kitchen_BoilerGroup", "COL_Electronics", z)
    m = Mesh()
    fy = 0.82  # extract fan in the end wall
    m.box(at(L - 0.02, fy - 0.14, 2.68), at(L, fy + 0.14, 2.96), W)
    m.cyl(at(L - 0.05, fy, 2.82), at(L - 0.01, fy, 2.82), 0.10, W, 24)
    m.cyl(at(L - 0.055, fy, 2.82), at(L - 0.045, fy, 2.82), 0.08, "MAT_Laptop_Grey", 24)
    m.cyl(at(L - 0.060, fy, 2.82), at(L - 0.050, fy, 2.82), 0.026, W, 14)
    b = (3.41, 0.77)  # self-acting extinguisher
    m.lathe(at(*b, 2.96), [(0, 0), (0.06, 0.006), (0.115, 0.035), (0.138, 0.075), (0.135, 0.115), (0.10, 0.155), (0.04, 0.175), (0, 0.176)], R, 28)
    m.cyl(at(*b, 3.13), at(*b, CEIL_H), 0.008, STEEL, 8)
    m.lathe(at(*b, 2.91), [(0, 0), (0.022, 0.015), (0.018, 0.05), (0, 0.05)], "MAT_Metal_Chrome", 10)
    m.lathe(at(2.75, 0.84, CEIL_H - 0.05), [(0, 0), (0.045, 0), (0.052, 0.03), (0.052, 0.05), (0, 0.05)], W, 16)  # smoke detector
    k = at(1.12, D - 0.14, 0.77)  # kettle, photo 10
    m.lathe(k, [(0, 0), (0.085, 0), (0.085, 0.02), (0.08, 0.03), (0.07, 0.19), (0.055, 0.215), (0, 0.225)], "MAT_Metal_Chrome", 24)
    m.tube([(k[0], k[1] - 0.06, k[2] + 0.20), (k[0], k[1] - 0.13, k[2] + 0.19), (k[0], k[1] - 0.125, k[2] + 0.06), (k[0], k[1] - 0.08, k[2] + 0.04)], 0.011, "MAT_Plastic_Black", 8)
    m.obj("GEO_Kitchen_Appliances", "COL_Electronics", z)


def hall_and_street():
    leafy_plant(0.62, 40, 1, 0.105, 0.20).obj("GEO_Plant_Hall", "COL_Decoration", "hall", loc=(-0.92, Y_G + 0.24, F))
    palm = leafy_plant(0.60, 30, 7, 0.19, 0.38).data("ME_Plant_Entrance")
    for i, (x, y, h) in enumerate(((-4.93, -11.15, 0.02), (-4.80, -10.38, 0.42))):
        place(palm, f"GEO_Plant_Entrance_{i + 1}", "COL_Decoration", "exterior", loc=(x, y, h))
    # CCTV domes and smoke detectors visible in photos 04, 05, 17
    m = Mesh()
    for x, y in (east(0.55, -0.6), west(2.2, 1.3)):
        m.lathe((x, y, F + 3.18), [(0, 0), (0.045, 0.02), (0.055, 0.07), (0.055, 0.20), (0.075, 0.21), (0.075, 0.27), (0, 0.27)], "MAT_Plastic_White", 16)
        m.lathe((x, y, F + 3.172), [(0, 0), (0.026, 0.008), (0.03, 0.03), (0, 0.03)], "MAT_Screen_Off", 12)
    m.obj("GEO_Hall_Cameras", "COL_Electronics", "hall")
    m = Mesh()
    for x, y in ((1.4, -3.0), west(5.5, 0.78)):
        m.lathe((x, y, F + CEIL_H - 0.05), [(0, 0), (0.045, 0), (0.052, 0.03), (0.052, 0.05), (0, 0.05)], "MAT_Plastic_White", 16)
    m.obj("GEO_Hall_SmokeDetectors", "COL_Electronics", "hall")


def create_furniture():
    with turned(EAST):
        study_room()
    with turned(WEST):
        kitchen()
    hall_and_street()
