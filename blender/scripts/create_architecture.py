"""Building shell, partitions, staircase and facade, all driven by itla_lib/plan.py."""
import math

from itla_lib import logo
from itla_lib.geo import Mesh, turned
from itla_lib.plan import *  # noqa: F403

FL, SK, WH = "MAT_Floor_ConcreteTile", "MAT_Skirting_Concrete", "MAT_Wall_White"
BP, BK, CG = "MAT_Wall_BeigePanel", "MAT_Trim_Black", "MAT_Ceiling_Graphite"
GC, GF, GE = "MAT_Glass_Clear", "MAT_Glass_Frosted", "MAT_Glass_Edge"
CH, WD = "MAT_Metal_Chrome", "MAT_Wall_WoodPanel"


class Wall:
    """Local frame on a vertical plane: s runs to the viewer's right, d goes away from the viewer (into the room)."""

    def __init__(self, axis, at, s0, facing):
        # facing: direction the visible side looks at: 'n','s','e','w'
        self.at, self.s0, self.facing = at, s0, facing

    def p(self, s, d, z):
        f = self.facing
        if f == "s":
            return (self.s0 + s, self.at + d, F + z)
        if f == "n":
            return (self.s0 - s, self.at - d, F + z)
        if f == "e":
            return (self.at - d, self.s0 + s, F + z)
        return (self.at + d, self.s0 - s, F + z)

    def right(self):
        return {"s": (1, 0, 0), "n": (-1, 0, 0), "e": (0, 1, 0), "w": (0, -1, 0)}[self.facing]

    def box(self, m, s, d, z, mat, skip=""):
        m.box(self.p(s[0], d[0], z[0]), self.p(s[1], d[1], z[1]), mat, skip)

    def sheet(self, m, s, d, z, mat, u=None):
        if s[1] - s[0] < 1e-4 or z[1] - z[0] < 1e-4:
            return
        size = u or 1.0
        m.decal(self.p(s[0], d, z[0]), self.right(), s[1] - s[0], z[1] - z[0], mat, u=(s[0] / size, s[1] / size))


GD = 0.10  # glazing sits this far behind the skirting face


def glazed(name, wall, length, zone, doors=(), panels=1.25, solid=(), band=True, end_posts=(True, True), corners=(None, None)):
    """Glass partition with concrete upstand, frosted film, logo band and frameless doors.

    doors: [(s_start, width, handle_side, sign, number)]; solid: [(s0, s1)] parts occupied by pillars/columns.
    corners: what happens at each end. "a" and "b" mark the two partitions that meet at an outer corner: their glass stops where
    the panes touch, and "b" leaves the corner block of upstand and beam to "a", so that no faces coincide.
    """
    def ends(at_a, at_b):
        lo, hi = ({"a": at_a, "b": at_b}.get(c, 0.0) for c in corners)
        return lambda a, b: (max(a, lo), min(b, length - hi))

    pane, upstand, beam, bar = ends(GD, GD), ends(0.0, 0.22), ends(0.0, 0.24), ends(GD - 0.03, GD + 0.03)
    arch, glas, brand = Mesh(), Mesh(), Mesh()
    cuts = sorted([(s, s + w, "door", (h, sign, no)) for s, w, h, sign, no in doors] + [(a, b, "solid", None) for a, b in solid])
    spans, cur = [], 0.0
    for a, b, kind, info in cuts:
        if a - cur > 0.02:
            spans.append((cur, a, "glass", None))
        spans.append((a, b, kind, info))
        cur = b
    if length - cur > 0.02:
        spans.append((cur, length, "glass", None))
    wall.box(arch, beam(0, length), (0.0, 0.24), (GLASS_H, CEIL_H), CG)  # beam above the partition
    for a, b, kind, info in spans:
        if kind == "solid":
            continue
        if kind == "glass":
            wall.box(arch, upstand(a, b), (0, 0.22), (0, SKIRT), SK, "b")
            wall.box(arch, bar(a, b), (GD - 0.03, GD + 0.03), (SKIRT, SKIRT + 0.045), BK)
            wall.sheet(glas, pane(a, b), GD, (SKIRT + 0.045, DOOR_H), GF)
            wall.sheet(glas, pane(a, b), GD, (DOOR_H, GLASS_H), GC)
            n = max(1, round((b - a) / panels))
            for i in range(1, n):
                s = a + (b - a) * i / n
                wall.box(glas, (s - 0.004, s + 0.004), (GD - 0.006, GD + 0.006), (SKIRT, GLASS_H), GE)
        else:
            h, sign, no = info
            hinge, pull = (b, a) if h == "l" else (a, b)
            k = 1 if h == "l" else -1
            wall.sheet(glas, (a + 0.008, b - 0.008), GD, (0.012, DOOR_H), GF)
            wall.sheet(glas, (a, b), GD, (DOOR_H + 0.01, GLASS_H), GC)
            for s in (a, b):
                wall.box(glas, (s - 0.004, s + 0.004), (GD - 0.006, GD + 0.006), (0.0, GLASS_H), GE)
            for s0, z0, z1, w in ((hinge, DOOR_H - 0.07, DOOR_H + 0.05, 0.17), (hinge, 0.005, 0.06, 0.17), (pull, 0.005, 0.06, 0.17)):
                e = s0 - w if s0 == b else s0 + w
                wall.box(arch, (min(s0, e), max(s0, e)), (GD - 0.022, GD + 0.022), (z0, z1), CH)
            wall.box(arch, (hinge - 0.03, hinge + 0.03), (GD - 0.02, GD + 0.02), (2.47, 2.53), CH)
            x = pull + k * 0.09
            arch.tube([wall.p(x, GD - 0.065, 0.78), wall.p(x, GD - 0.065, 1.42)], 0.016, CH, 12)
            for z in (0.90, 1.30):
                arch.tube([wall.p(x, GD - 0.065, z), wall.p(x, GD, z)], 0.009, CH, 8)
            c = (a + b) / 2
            if sign:
                wall_sign(brand, wall, c - 0.18, 1.52, 0.36, 0.12, sign)
            if no:
                number(brand, wall, c, 1.88, no)
        if band:
            wall.sheet(brand, pane(a, b), GD - 0.004, BAND_Z, "MAT_Brand_LogoBand", 0.54)
    for s, on, corner in zip((0.0, length), end_posts, corners):
        if corner == "a":  # one post, or the bare glass edge, for both partitions
            q, r, mat, m = abs(s - GD), *((0.03, BK, arch) if on else (0.005, GE, glas))
            wall.box(m, (q - r, q + r), (GD - r, GD + r), (SKIRT, GLASS_H), mat)
        elif on and not corner:
            q = min(max(s, 0.025), length - 0.025)
            wall.box(arch, (q - 0.025, q + 0.025), (GD - 0.03, GD + 0.03), (SKIRT, GLASS_H), BK)
    arch.obj(f"GEO_{name}_Frame", "COL_Architecture", zone)
    glas.obj(f"GEO_{name}_Glass", "COL_Architecture", zone)
    if brand.f:
        brand.obj(f"GEO_{name}_Branding", "COL_Branding", zone)


def wall_sign(m, wall, s, z, w, h, mat):
    m.decal(wall.p(s, GD - 0.008, z), wall.right(), w, h, mat)


def glyph(ch, size, font, extrude=0.0):
    """Faces of one character as lists of (right, up, depth), centred on x; falls back to Blender's bundled font."""
    import os

    import bpy

    cu = bpy.data.curves.new("tmp", "FONT")
    path = "C:/Windows/Fonts/" + font
    if os.path.exists(path):
        cu.font = bpy.data.fonts.load(path, check_existing=True)
    cu.body, cu.size, cu.extrude, cu.align_x, cu.resolution_u = ch, size, extrude, "CENTER", 3
    o = bpy.data.objects.new("tmp", cu)
    bpy.context.scene.collection.objects.link(o)
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    out = [[tuple(me.vertices[v].co) for v in p.vertices] for p in me.polygons if p.area > 1e-8]  # font triangulation leaves collinear slivers
    bpy.data.objects.remove(o)
    bpy.data.curves.remove(cu)
    bpy.data.meshes.remove(me)
    return out


def number(m, wall, c, z, no):
    """Small dark serif room number (photos 02, 06, 09)."""
    for f in glyph(no, 0.085, "georgiab.ttf"):
        m.face([wall.p(c + x, GD - 0.006, z + y) for x, y, _ in f], BK, uvs=[(0, 0)] * len(f))


def solid(name, a, b, zone, mat=WH, top=GLASS_H + 0.02, evidence="estimated", skirting=True, z0=0.0):
    """Opaque wall block a=(x,y) b=(x,y): white up to the beams, graphite above, concrete upstand below."""
    m = Mesh()
    m.box((*a, F + z0), (*b, F + top), mat)
    m.box((*a, F + top), (*b, F + CEIL_H), CG)
    if skirting:
        x0, x1 = sorted((a[0], b[0]))
        y0, y1 = sorted((a[1], b[1]))
        m.box((x0 - 0.012, y0 - 0.012, F), (x1 + 0.012, y1 + 0.012, F + SKIRT - 0.05), SK, "b")
    return m.obj(f"GEO_{name}", "COL_Architecture", zone, evidence)


def beige_cladding(m, wall, s0, s1, z0=SKIRT, z1=PANEL_H, d=-0.018, width=1.2, trim=True):
    wall.box(m, (s0, s1), (d, 0.0), (z0, z1), BP)
    if trim:
        wall.box(m, (s0, s1), (d - 0.002, 0.0), (z1, z1 + 0.012), BK)
        n = max(1, round((s1 - s0) / width))
        for i in range(1, n):
            s = s0 + (s1 - s0) * i / n
            wall.box(m, (s - 0.003, s + 0.003), (d - 0.0015, 0.0), (z0, z1), BK)


def pillar(name, x0, y0, x1, y1, zone, moss=None):
    """Beige-clad pillar with black corner trims, white head and concrete base (photos 01, 02, 03, 05)."""
    m = Mesh()
    m.box((x0 + 0.02, y0 + 0.02, F), (x1 - 0.02, y1 - 0.02, F + CEIL_H), WH)
    m.box((x0, y0, F + SKIRT), (x1, y1, F + PANEL_H), BP)
    m.box((x0 - 0.02, y0 - 0.02, F), (x1 + 0.02, y1 + 0.02, F + SKIRT), SK)
    m.box((x0 - 0.001, y0 - 0.001, F + PANEL_H), (x1 + 0.001, y1 + 0.001, F + PANEL_H + 0.014), BK)
    for x in (x0, x1):
        for y in (y0, y1):
            m.box((x - 0.012, y - 0.012, F + SKIRT), (x + 0.012, y + 0.012, F + PANEL_H + 0.014), BK)
    m.obj(f"GEO_{name}", "COL_Architecture", zone)
    if moss:
        moss_tuft(name, *moss, zone)


def moss_tuft(name, x, y, z, nx, ny, zone, w=0.24, h=0.42):
    import random

    r = random.Random(name)
    m = Mesh()
    tx, ty = -ny, nx
    for _ in range(620):
        u, v = r.uniform(-1, 1), r.uniform(-1, 1)
        if u * u + v * v > 1.05:
            continue
        dep = 0.02 + 0.10 * math.sqrt(max(0, 1.05 - u * u - v * v)) * r.uniform(0.5, 1.1)
        c = (x + tx * u * w / 2 + nx * dep, y + ty * u * w / 2 + ny * dep, F + z + v * h / 2)
        a, l, tilt = r.uniform(0, 6.28), r.uniform(0.018, 0.034), r.uniform(-0.6, 0.6)
        dx, dz = math.cos(a) * l, math.sin(a) * l
        m.face([(c[0] + tx * dx, c[1] + ty * dx, c[2] + dz), (c[0] - tx * dz * 0.5 + nx * l * tilt, c[1] - ty * dz * 0.5 + ny * l * tilt, c[2] + dx * 0.5),
                (c[0] - tx * dx, c[1] - ty * dx, c[2] - dz), (c[0] + tx * dz * 0.5, c[1] + ty * dz * 0.5, c[2] - dx * 0.5)], "MAT_Leaf_Green", uvs=[(0, 0), (1, 0), (1, 1), (0, 1)])
    m.obj(f"GEO_{name}_Moss", "COL_Decoration", zone)


def leaf_carpet(m, origin, u, v, n, count, seed, size=1.0):
    """Scatters small tilted leaves over the rectangle origin + s*u + t*v with outward normal n."""
    import random

    r = random.Random(seed)
    lu, lv = math.dist((0, 0, 0), u), math.dist((0, 0, 0), v)
    eu, ev = [c / lu for c in u], [c / lv for c in v]
    for _ in range(count):
        s, t, d = r.random(), r.random(), r.uniform(0.004, 0.03)
        a, l, w = r.uniform(0, 6.283), r.uniform(0.014, 0.026) * size, r.uniform(0.006, 0.011) * size
        c = [origin[i] + u[i] * s + v[i] * t + n[i] * d for i in range(3)]
        p = [eu[i] * math.cos(a) + ev[i] * math.sin(a) for i in range(3)]
        q = [-eu[i] * math.sin(a) + ev[i] * math.cos(a) for i in range(3)]
        k = r.uniform(-0.9, 0.9)
        tip = lambda f, g: tuple(c[i] + p[i] * f + q[i] * g + n[i] * k * f for i in range(3))
        m.face([tip(-l, 0), tip(0, -w), tip(l, 0), tip(0, w)], "MAT_Leaf_Moss", uvs=[(0, 0), (1, 0), (1, 1), (0, 1)])


# --------------------------------------------------------------------------- floors and ceilings
def slabs():
    sx1, sy1 = east(STUDY["x0"], STUDY["y1"])  # plan corner of the study room next to the street and the light well
    px0, px1 = east(STUB[1], 0)[0], east(STUB[0], 0)[0]  # passage in front of the study room
    kx, cx = west(X_KITCHEN, 0)[0], west(X_CLAUDE_END, 0)[0]
    nx, sc7, wn = X_EBOX - X_WEST, east(X_SCRATCH_7, 0)[0], ST_N + 0.15
    c0, c1 = -Y_CORR7, -Y_SCRATCH_N  # narrow corridor
    shared_hall = [(0, wn, X_EBOX, HALL_N), (X_EBOX, c0, nx, c1), (px0, -4.4, px1, c0), (cx, 0, 0, 1.55), (kx, -2.05, cx, 1.55)]
    shared_back = [(X_EBOX, c1, nx, -SCRATCH_BACK), (kx, 1.55, 0, WEST[1] - Y_G), (cx, Y_CLAUDE, 0, 0), (X_EBOX + 0.1, Y_UPPER_GLASS, px0, c0), (ST_W - 0.15, Y_UPPER_GLASS, X_EBOX + 0.1, Y_G)]
    tiles = {
        "hall": [(ST_POST + 0.05, Y_G, X_EBOX, ST_S), (ST_E + 0.15, ST_S, X_EBOX, wn), *shared_hall],
        "study-room": [(px1, sy1, sx1, c0)],
        "back-rooms": shared_back,
    }
    for zone, rects in tiles.items():
        m = Mesh()
        for x0, y0, x1, y1 in rects:
            m.face([(x0, y0, F), (x1, y0, F), (x1, y1, F), (x0, y1, F)], FL)
        m.obj(f"GEO_Floor_{zone}", "COL_Architecture", zone)
    m = Mesh()
    m.box((ST_WI, Y_G, F - 0.02), (ST_POST + 0.05, ST_S, F), "MAT_Floor_BlackTile", "b")
    m.obj("GEO_Floor_BlackStrip", "COL_Architecture", "hall")
    k = KITCHEN
    m = Mesh()
    m.face([(k["x0"], k["y0"], F), (k["x1"], k["y0"], F), (k["x1"], k["y1"], F), (k["x0"], k["y1"], F)], "MAT_Floor_BlackTile")
    with turned(WEST):
        m.obj("GEO_Floor_Kitchen", "COL_Architecture", "kitchen")
    # structural slab under the upper floor, with the stair opening left free
    m = Mesh()
    for x0, y0, x1, y1 in ((FACADE_X[0], Y_UPPER_GLASS, ST_W, 0), (ST_W, Y_UPPER_GLASS, ST_WI, Y_G), (ST_WI, Y_UPPER_GLASS, FACADE_X[1], ST_S), (ST_E, ST_S, FACADE_X[1], 0), (ST_W, ST_N, ST_E, 0), (FACADE_X[0], 0, FACADE_X[1], Y_BACK)):
        m.box((x0 + 0.04, y0 + 0.04, F - 0.30), (x1 - 0.04, y1 - 0.04, F - 0.021), "MAT_Ceiling_Graphite")
    m.obj("GEO_Slab_Upper", "COL_Architecture", "exterior", "unseen")
    # ceilings, one per zone so that modules stay independent
    for zone, rects in {
        "hall": [(ST_W, Y_G, X_EBOX, wn), *shared_hall],
        "study-room": [(px1, sy1, sx1, c0)],
        "kitchen": [(*west(k["x1"], k["y1"]), *west(X_KITCHEN, k["y0"]))],
        "back-rooms": shared_back,
    }.items():
        m = Mesh()
        for x0, y0, x1, y1 in rects:
            m.box((x0, y0, F + CEIL_H), (x1, y1, F + CEIL_H + 0.12), CG)
        m.obj(f"GEO_Ceiling_{zone}", "COL_Architecture", zone)


# --------------------------------------------------------------------------- partitions
def partitions():
    # south front of the hall: HR (1) and reception (0), photos 06 / 09, viewer looks south
    w = Wall("x", Y_G, X_EBOX, "n")
    L = X_EBOX - ST_W
    c0, c1 = X_EBOX - HR_COL[1], X_EBOX - HR_COL[0]
    glazed("RoomFront_South", w, L, "hall", doors=[(0.40, 0.77, "r", "MAT_Sign_HR", "1"), (X_EBOX - 0.37, 0.79, "l", "MAT_Sign_Reception", "0")], solid=[(c0, c1)])
    m = Mesh()
    m.box((HR_COL[0], Y_G - 0.25, F + 0.23), (HR_COL[1], Y_G + 0.06, F + CEIL_H), "MAT_Column_Slate")
    m.box((HR_COL[0] - 0.02, Y_G - 0.25, F + 0.23), (HR_COL[1] + 0.02, Y_G + 0.085, F + 0.47), "MAT_Column_Slate")
    m.box((HR_COL[0] - 0.02, Y_G - 0.2, F), (HR_COL[1] + 0.02, Y_G, F + 0.23), SK)
    m.obj("GEO_Column_HR", "COL_Architecture", "hall")
    # small glass room between the hall and the passage to the study room; its left edge in photo 06
    glazed("SouthEastBox_West", Wall("y", X_EBOX, -Y_CORR7, "w"), -Y_CORR7 - Y_G, "hall", end_posts=(False, True), corners=("a", None))
    # hall side of the Claude room block and north end of the hall: not photographed
    glazed("ClaudeRoom_HallSide", Wall("y", 0.0, Y_CLAUDE, "e"), -Y_CLAUDE, "hall", corners=(None, "a"))
    m = Mesh()
    w = Wall("x", HALL_N, 0.0, "s")
    w.box(m, (0, X_EBOX + 0.12), (0, 0.12), (0, GLASS_H + 0.02), WH)
    w.box(m, (0, X_EBOX + 0.12), (0, 0.12), (GLASS_H + 0.02, CEIL_H), CG)
    w.box(m, (0, X_EBOX), (-0.03, 0), (0, SKIRT), SK)
    beige_cladding(m, w, 0.0, X_EBOX)
    m.obj("GEO_Hall_NorthEnd", "COL_Architecture", "hall", "unseen")
    with turned(EAST):
        east_partitions()
    with turned(WEST):
        west_partitions()


def east_partitions():
    """Scratch room (5), room 7, narrow corridor and passage to the study room, in the EAST frame."""
    # Scratch room (5) front and its return into the narrow corridor, photos 02 / 04 / 05
    glazed("ScratchRoom_East", Wall("y", 0.0, -1.98, "e"), 1.98 + Y_SCRATCH_N, "hall", doors=[(0.03, 0.84, "l", "MAT_Sign_Scratch", "5")], end_posts=(True, False), corners=(None, "a"))
    pillar("Pillar_Scratch", -0.12, -2.34, 0.14, -2.01, "hall", moss=(0.14, -2.12, 2.42, 1, 0))
    glazed("Corridor7_South", Wall("x", Y_SCRATCH_N, 0.0, "n"), -X_WEST, "hall", doors=[(-X_SCRATCH_7 + 0.02, 0.72, "l", None, "7")], solid=[(-X_SCRATCH_7 - 0.26, -X_SCRATCH_7)], corners=("b", None))
    pillar("Pillar_Room7", X_SCRATCH_7, Y_SCRATCH_N - 0.2, X_SCRATCH_7 + 0.26, Y_SCRATCH_N + 0.03, "hall", moss=(X_SCRATCH_7 + 0.13, Y_SCRATCH_N + 0.03, 2.35, 0, 1))
    solid("Hall_EastWall", (-0.12, -HALL_N), (0.0, -2.34), "hall", evidence="unseen")
    # small room seen across the passage (photo 04) and its side seen from the study room (photo 17)
    glazed("NorthRooms_South", Wall("x", Y_CORR7, STUB[1], "s"), -STUB[1], "hall", end_posts=(False, False), corners=("a", "b"))
    glazed("NorthRooms_West", Wall("y", STUB[1], 4.4, "w"), 4.4 - Y_CORR7, "hall", end_posts=(True, False), corners=(None, "b"))
    m = Mesh()
    m.box((STUB[0], 4.4, F), (STUB[1], 4.52, F + GLASS_H), WH)
    m.box((STUB[0], 4.4, F + GLASS_H), (STUB[1], 4.52, F + CEIL_H), CG)
    m.obj("GEO_Passage_End", "COL_Architecture", "hall", "unseen")

    # narrow corridor: beige panelled wall of the study room and dark timber door at the end (photos 03 / 07)
    m = Mesh()
    w = Wall("x", Y_CORR7, X_WEST, "s")
    n = STUB[0] - X_WEST
    w.box(m, (0, n), (0, 0.14), (0, GLASS_H + 0.02), WH)
    w.box(m, (0, n), (0, 0.14), (GLASS_H + 0.02, CEIL_H), CG)
    w.box(m, (0, n), (-0.03, 0), (0, SKIRT), SK)
    beige_cladding(m, w, 0.0, n - 0.02)
    w.box(m, (n - 0.35, n - 0.33), (-0.025, 0), (SKIRT, PANEL_H), BK)
    w.box(m, (n - 0.02, n + 0.01), (-0.03, 0.15), (SKIRT, PANEL_H), BK)
    m.obj("GEO_Corridor7_PanelWall", "COL_Architecture", "hall")
    m = Mesh()
    w = Wall("y", X_WEST, Y_SCRATCH_N, "e")
    n = Y_CORR7 - Y_SCRATCH_N
    w.box(m, (0, n), (0, 0.15), (2.40, GLASS_H + 0.02), WH)
    w.box(m, (0, n), (0, 0.15), (GLASS_H + 0.02, CEIL_H), CG)
    w.box(m, (n - 0.14, n), (0, 0.15), (0, 2.40), BP)
    m.obj("GEO_Corridor7_EndWall", "COL_Architecture", "hall")
    timber_door("GEO_Corridor7_TimberDoor", w, 0.0, n - 0.14, 2.40, "hall", side=0.16)


def west_partitions():
    """Kitchen corridor with the Claude room (2), kitchen front and WC recess, in the WEST frame."""
    glazed("KitchenBox_HallSide", Wall("y", X_EBOX, 0.0, "w"), HALL_N - WEST[1], "hall", corners=("a", None))
    e = X_KITCHEN - 0.3
    glazed("KitchenBox_Corridor", Wall("x", 0.0, e, "n"), e - X_EBOX, "hall", doors=[(e - 8.08, 0.80, "r", None, None), (e - 6.98, 0.80, "l", None, None)], solid=[(e - 7.24, e - 7.02)], corners=(None, "b"))
    pillar("Pillar_KitchenBox", 7.02, -0.18, 7.24, 0.03, "hall", moss=(7.13, 0.03, 2.33, 0, 1))
    # opposite side: glass up to the column, then the Claude room (2)
    glazed("ClaudeBox_South", Wall("x", 1.55, X_EBOX, "s"), X_COL2[0] - X_EBOX, "hall", corners=("b", None))
    pillar("Column_Claude", X_COL2[0], 1.35, X_COL2[1], 1.80, "hall")
    glazed("ClaudeRoom_South", Wall("x", 1.55, X_COL2[1], "s"), X_CLAUDE_END - X_COL2[1], "hall", doors=[(0.02, 0.70, "l", "MAT_Sign_Claude", "2")])

    # kitchen end of the corridor (photo 01)
    m = Mesh()
    w = Wall("y", X_KITCHEN, 1.32, "w")
    y1 = 3.6
    for a, b in ((-(y1 - 1.32), 0.0), (1.12, 1.32 + 0.0)):
        w.box(m, (a, b), (0, 0.12), (0, GLASS_H + 0.02), WH)
        w.box(m, (a, b), (-0.03, 0), (0, SKIRT), SK)
        beige_cladding(m, w, a, b)
    w.box(m, (-(y1 - 1.32), 1.32), (0, 0.12), (GLASS_H + 0.02, CEIL_H), CG)
    for a, b in ((-0.0, 0.05), (1.07, 1.12)):
        w.box(m, (a, b), (-0.02, 0.12), (0, GLASS_H), BK)
    w.box(m, (0, 1.12), (-0.02, 0.12), (GLASS_H - 0.05, GLASS_H), BK)
    m.obj("GEO_KitchenFront_Wall", "COL_Architecture", "hall")
    g, h, b = Mesh(), Mesh(), Mesh()
    w.sheet(g, (0.05, 0.36), 0.05, (0.01, DOOR_H), GF)
    w.sheet(g, (0.05, 0.36), 0.05, (DOOR_H, GLASS_H - 0.05), GC)
    w.sheet(g, (0.37, 1.07), 0.05, (0.01, DOOR_H), GF)
    w.sheet(g, (0.37, 1.07), 0.05, (DOOR_H + 0.01, GLASS_H - 0.05), GC)
    w.box(g, (0.361, 0.369), (0.044, 0.056), (0, GLASS_H - 0.05), GE)
    for z0, z1 in ((DOOR_H - 0.06, DOOR_H + 0.05), (0.005, 0.06)):
        w.box(h, (0.36, 0.53), (0.028, 0.072), (z0, z1), CH)
    w.box(h, (0.90, 1.06), (0.028, 0.072), (0.005, 0.06), CH)
    h.tube([w.p(0.98, -0.015, 0.80), w.p(0.98, -0.015, 1.42)], 0.016, CH, 12)
    for z in (0.92, 1.30):
        h.tube([w.p(0.98, -0.015, z), w.p(0.98, 0.05, z)], 0.009, CH, 8)
    b.decal(w.p(0.52, 0.044, 1.52), w.right(), 0.36, 0.12, "MAT_Sign_Kitchen")
    b.decal(w.p(0.11, 0.044, 1.45), w.right(), 0.19, 0.10, "MAT_Sign_WCArrow")
    g.obj("GEO_KitchenFront_Glass", "COL_Architecture", "hall")
    h.obj("GEO_KitchenFront_Hardware", "COL_Architecture", "hall")
    b.obj("GEO_KitchenFront_Signs", "COL_Branding", "hall")
    solid("WcRecess_West", (X_CLAUDE_END, 1.57), (X_CLAUDE_END + 0.12, 3.6), "hall", evidence="unseen")
    solid("WcRecess_North", (X_CLAUDE_END, 3.6), (X_KITCHEN + 0.12, 3.72), "hall", evidence="unseen")
    solid("Corridor_EastReturn", (X_KITCHEN - 0.3, -0.18), (X_KITCHEN + 0.12, 0.0), "hall", mat=WH)


def timber_door(name, w, s0, s1, h, zone, side=0.0, d=0.03):
    """Dark timber frame door: glazed top, solid bottom panel, optional side light (photos 03, 20)."""
    m, wd = Mesh(), "MAT_Wood_DarkFrame"
    fr = lambda a, b, z0, z1, dd=(0.0, 0.08), mat=wd: w.box(m, (a, b), (d + dd[0], d + dd[1]), (z0, z1), mat)
    fr(s0, s0 + 0.05, 0, h)
    fr(s1 - 0.05, s1, 0, h)
    fr(s0, s1, h - 0.06, h)
    a = s0 + 0.05
    if side:
        fr(a, a + side, 0, 0.92, mat=WH)
        w.sheet(m, (a, a + side), d + 0.04, (0.95, h - 0.06), GC)
        fr(a, a + side, 0.90, 0.95)
        fr(a + side, a + side + 0.05, 0, h)
        a += side + 0.05
    b = s1 - 0.05
    fr(a, a + 0.09, 0.01, h - 0.06, (-0.01, 0.06))
    fr(b - 0.09, b, 0.01, h - 0.06, (-0.01, 0.06))
    for z0, z1 in ((0.01, 0.12), (0.86, 0.98), (h - 0.16, h - 0.06)):
        fr(a, b, z0, z1, (-0.01, 0.06))
    fr(a + 0.09, b - 0.09, 0.12, 0.86, (0.01, 0.05))
    w.sheet(m, (a + 0.09, b - 0.09), d + 0.03, (0.98, h - 0.16), GC)
    m.tube([w.p(a + 0.045, d - 0.03, 1.02), w.p(a + 0.045, d - 0.05, 1.02), w.p(a + 0.045, d - 0.05, 1.14)], 0.010, "MAT_Metal_BlackSteel", 8)
    m.obj(name, "COL_Architecture", zone)


def back_rooms():
    """Rooms behind the glass whose interiors were not photographed: only plain volumes, no furniture."""
    z, u = "back-rooms", "unseen"
    solid("Div_Reception_HR", (HR_COL[0] + 0.12, Y_UPPER_GLASS + 0.1), (HR_COL[1] - 0.12, Y_G - 0.25), z)
    solid("Div_HR_East", (X_EBOX + 0.02, Y_UPPER_GLASS + 0.1), (X_EBOX + 0.14, Y_G), z)
    solid("Reception_West", (ST_W - 0.15, Y_UPPER_GLASS + 0.1), (ST_W, Y_G - 0.02), z, evidence=u)
    solid("Claude_Back", (west(X_CLAUDE_END + 0.12, 0)[0], ST_N + 0.15), (-0.01, Y_CLAUDE), z, evidence=u)
    with turned(EAST):
        solid("Div_Scratch_7", (X_SCRATCH_7 - 0.06, SCRATCH_BACK), (X_SCRATCH_7 + 0.06, Y_SCRATCH_N - 0.24), z, evidence=u)
        solid("Scratch_Back", (X_WEST - 0.15, SCRATCH_BACK - 0.12), (-0.13, SCRATCH_BACK), z, evidence=u)
        solid("West_Room7", (X_WEST - 0.15, SCRATCH_BACK), (X_WEST, Y_SCRATCH_N), z, evidence=u)
        solid("NorthRooms_StudySide", (STUB[1] - 0.02, 4.52), (STUB[1] + 0.10, -Y_UPPER_GLASS - 0.1), z, evidence=u)
    with turned(WEST):
        solid("KitchenBox_Back", (X_EBOX + 0.02, Y_G - 0.12), (X_KITCHEN, Y_G), z, evidence=u)
        solid("KitchenBox_Div", (7.06, Y_G), (7.18, -0.2), z, evidence=u)
        solid("KitchenBox_Side", (X_KITCHEN - 0.12, Y_G), (X_KITCHEN, -0.2), z, evidence=u)
        solid("KitchenBox_HallWall", (X_EBOX, Y_G), (X_EBOX + 0.12, WEST[1] - HALL_N - 0.12), z, evidence=u)
        solid("Claude_Side", (X_CLAUDE_END, 3.6), (X_CLAUDE_END + 0.12, WEST[1] - Y_CLAUDE), z, evidence=u)


def study_shell():
    """Study room shell from photos 17-20: white walls, timber window and door, full-height glazing (EAST frame)."""
    z = "study-room"
    x0, x1, y0, y1 = (STUDY[k] for k in ("x0", "x1", "y0", "y1"))
    m = Mesh()
    south = Wall("x", y0, x1, "n")  # inner face of the corridor wall
    L = x1 - x0
    south.box(m, (0, L), (-0.003, 0.0005), (0, GLASS_H + 0.02), WH, "")  # stands proud of the corridor wall behind it
    south.box(m, (0, L), (-0.25, 0.0005), (GLASS_H + 0.02, CEIL_H), CG)
    south.box(m, (0, L), (-0.012, 0), (0, 0.2), SK)
    # east wall, white, with the glass entrance at its south end
    e = Wall("y", x1, y1, "w")
    door = 1.05
    e.box(m, (0, y1 - y0 - door), (0, 0.12), (0, GLASS_H + 0.02), WH)
    e.box(m, (0, y1 - y0 - door), (-0.012, 0), (0, 0.2), SK)
    e.box(m, (0, y1 - y0 + 0.14), (0, 0.12), (GLASS_H + 0.02, CEIL_H), CG)
    e.box(m, (y1 - y0 - door, y1 - y0 - door + 0.07), (-0.02, 0.13), (0, GLASS_H + 0.02), BK)
    # west wall with timber door (south) and timber window
    w = Wall("y", x0, y0, "e")
    op = [(0.18, 1.08, 0.0, 2.45), (1.95, 3.40, 0.95, 2.45)]
    cur = 0.0
    W = y1 - y0
    for a, b, za, zb in op:
        w.box(m, (cur, a), (0, 0.18), (0, GLASS_H + 0.02), WH)
        w.box(m, (a, b), (0, 0.18), (zb, GLASS_H + 0.02), WH)
        if za:
            w.box(m, (a, b), (0, 0.18), (0, za), WH)
        w.box(m, (cur, a), (-0.012, 0), (0, 0.2), SK)
        cur = b
    w.box(m, (op[1][0], W), (-0.012, 0), (0, 0.2), SK)
    w.box(m, (cur, W), (0, 0.18), (0, GLASS_H + 0.02), WH)
    w.box(m, (-0.14, W), (0, 0.18), (GLASS_H + 0.02, CEIL_H), CG)
    m.box((x0, y1 - 0.9, F + GLASS_H + 0.02), (x1, y1 - 0.62, F + CEIL_H), CG)  # beam carried by the two pillars
    m.box((x0, y1 - 0.9, F), (x0 + 0.32, y1 - 0.62, F + GLASS_H + 0.02), WH)
    m.box((x1 - 0.32, y1 - 0.9, F), (x1, y1 - 0.62, F + GLASS_H + 0.02), WH)
    m.box((x1 - 0.02, y1 - 0.62, F), (x1 - 0.002, y1, F + CEIL_H), "MAT_Column_Slate")
    m.box((x0, y1 - 0.08, F + GLASS_H + 0.02), (x1, y1 + 0.08, F + CEIL_H), CG)
    m.obj("GEO_Study_Walls", "COL_Architecture", z)
    timber_door("GEO_Study_TimberDoor", w, op[0][0], op[0][1], 2.45, z)
    a, b, za, zb = op[1]
    m, wd = Mesh(), "MAT_Wood_DarkFrame"
    for s0, s1, z0, z1 in ((a, b, za, za + 0.06), (a, b, zb - 0.06, zb), (a, a + 0.06, za, zb), (b - 0.06, b, za, zb), ((a + b) / 2 - 0.05, (a + b) / 2 + 0.05, za, zb)):
        w.box(m, (s0, s1), (0.08, 0.15), (z0, z1), wd)
    for s0, s1 in ((a + 0.06, (a + b) / 2 - 0.05), ((a + b) / 2 + 0.05, b - 0.06)):
        for p, q, z0, z1 in ((s0, s1, za + 0.06, za + 0.12), (s0, s1, zb - 0.12, zb - 0.06), (s0, s0 + 0.06, za, zb - 0.06), (s1 - 0.06, s1, za, zb - 0.06)):
            w.box(m, (p, q), (0.07, 0.13), (z0, z1), wd)
        w.sheet(m, (s0 + 0.06, s1 - 0.06), 0.10, (za + 0.12, zb - 0.12), GC)
    w.box(m, (a - 0.06, b + 0.06), (-0.14, 0.09), (za - 0.045, za), wd)
    m.obj("GEO_Study_TimberWindow", "COL_Architecture", z)
    # full-height glazing, right behind the street facade
    m = Mesh()
    n = 4
    for i in range(n):
        p, q = x0 + L * i / n, x0 + L * (i + 1) / n
        m.face([(p, y1, F + 0.06), (q, y1, F + 0.06), (q, y1, F + GLASS_H + 0.02), (p, y1, F + GLASS_H + 0.02)], GC)
        if i:
            m.box((p - 0.004, y1 - 0.006, F + 0.06), (p + 0.004, y1 + 0.006, F + GLASS_H), GE)
    m.box((x0, y1 - 0.05, F), (x1, y1 + 0.05, F + 0.06), BK)
    m.obj("GEO_Study_Glazing", "COL_Architecture", z)
    # glass entrance: fixed pane plus an open leaf (photo 17)
    m = Mesh()
    ys = y0 + door - 0.07
    m.face([(x1 + 0.06, ys, F + DOOR_H + 0.01), (x1 + 0.06, y0, F + DOOR_H + 0.01), (x1 + 0.06, y0, F + GLASS_H), (x1 + 0.06, ys, F + GLASS_H)], GC)
    m.box((x1 + 0.03, y0, F + DOOR_H - 0.06), (x1 + 0.09, y0 + 0.17, F + DOOR_H + 0.05), CH)
    m.face([(x1 + 0.08, y0 + 0.03, F + 0.012), (x1 + 0.92, y0 + 0.03, F + 0.012), (x1 + 0.92, y0 + 0.03, F + DOOR_H), (x1 + 0.08, y0 + 0.03, F + DOOR_H)], GC)
    m.box((x1 + 0.05, y0 + 0.01, F + 0.005), (x1 + 0.22, y0 + 0.05, F + 0.06), CH)
    m.obj("GEO_Study_Entrance", "COL_Architecture", z)
    m = Mesh()
    m.box((x0 - 2.0, y0 - 1.6, F - 0.3), (x0 - 1.9, y1 + 0.5, F + 3.6), WH)
    m.obj("GEO_Lightwell_Backdrop", "COL_Architecture", "study-room", "unseen")


PIPE_CASING = 0.25  # E: boxed pipes right of the kitchen door, photo 08


def kitchen_shell():
    k = KITCHEN
    x0, x1, y0, y1 = (k[a] for a in ("x0", "x1", "y0", "y1"))
    m = Mesh()
    m.box((x0, y1, F), (x1 + 0.12, y1 + 0.12, F + GLASS_H + 0.02), WH)
    m.box((x0, y1 - 0.25, F + GLASS_H + 0.02), (x1 + 0.12, y1 + 0.12, F + CEIL_H), CG)
    m.box((x1, y0 - 0.12, F), (x1 + 0.12, y1, F + GLASS_H + 0.02), WH)
    m.box((x1, y0 - 0.12, F + GLASS_H + 0.02), (x1 + 0.12, y1, F + CEIL_H), CG)
    m.box((x0, y0 - 0.12, F), (x1, y0, F + CEIL_H), WH)
    m.box((x0, y0, F), (x0 + 1.27, y0 + PIPE_CASING, F + CEIL_H), WH)  # pipe casing right of the door
    m.box((x1 - 0.26, y1 - 0.22, F), (x1, y1, F + GLASS_H + 0.02), WH)
    m.box((x0, y1 - 0.012, F), (x1, y1, F + 0.09), "MAT_Floor_BlackTile")
    m.box((x0, y0 - 0.01, F), (x0 + 1.282, y0 + PIPE_CASING + 0.012, F + 0.09), "MAT_Floor_BlackTile")
    m.obj("GEO_Kitchen_Walls", "COL_Architecture", "kitchen")


# --------------------------------------------------------------------------- staircase
def stair_steps():
    """[(polygon, top level index, riser edge)] - 23 risers, two winders turning right."""
    out = [([(ST_W, Y_GROUND_GLASS + 0.06), (-3.69, Y_GROUND_GLASS + 0.06), (ST_WI, ST_START), (ST_W, ST_START)], 1)]
    for i in range(9):
        y = ST_START + GOING * i
        out.append(([(ST_W, y), (ST_WI, y), (ST_WI, y + GOING), (ST_W, y + GOING)], 2 + i))

    def fan(cx, cy, a_from, corner_box, k0):
        x0, y0, x1, y1 = corner_box
        def hit(a):
            dx, dy = math.cos(a), math.sin(a)
            t = min(((x1 - cx) / dx if dx > 1e-9 else (x0 - cx) / dx if dx < -1e-9 else 1e9), ((y1 - cy) / dy if dy > 1e-9 else 1e9))
            return (cx + dx * t, cy + dy * t)
        for i in range(3):
            a, b = math.radians(a_from - 30 * i), math.radians(a_from - 30 * (i + 1))
            p = [(cx, cy), hit(a)]
            mid = math.radians(a_from - 45)
            if b < mid < a:
                p.append((x0 if a_from > 90 else x1, y1))
            p.append(hit(b))
            out.append((p, k0 + i))

    fan(ST_WI, ST_S, 180, (ST_W, ST_S, ST_WI, ST_N), 11)
    for i in range(6):
        x = ST_WI + GOING * i
        out.append(([(x, ST_S), (x + GOING, ST_S), (x + GOING, ST_N), (x, ST_N)], 14 + i))
    fan(ST_POST, ST_S, 90, (ST_POST, ST_S, ST_E, ST_N), 20)
    return out


def staircase():
    z = "stairs"
    m = Mesh()
    steps = stair_steps()
    for poly, k in steps:
        top = k * RISER
        cx, cy = sum(p[0] for p in poly) / len(poly), sum(p[1] for p in poly) / len(poly)
        m.prism(poly, max(0, top - 2.4 * RISER), top - 0.03, SK)
        m.prism([(x, y) for x, y in poly], top - 0.03, top, "MAT_Stair_Granite")
        del cx, cy
    # overhanging nosings on the straight flights
    for i in range(9):
        y = ST_START + GOING * i
        m.box((ST_W, y - 0.02, (2 + i) * RISER - 0.03), (ST_WI, y, (2 + i) * RISER), "MAT_Stair_Granite")
    for i in range(6):
        x = ST_WI + GOING * i
        m.box((x - 0.02, ST_S, (14 + i) * RISER - 0.03), (x, ST_N, (14 + i) * RISER), "MAT_Stair_Granite")
    m.box((ST_POST, ST_S - 0.02, F - RISER), (ST_E, ST_S, F), "MAT_Stone_Black")
    m.obj("GEO_Stair_Steps", "COL_Architecture", z)

    walls, trim = Mesh(), Mesh()
    t = 0.15
    yf = Y_GROUND_GLASS + 0.06
    # beige lower walls
    walls.box((ST_W - t, yf, 0), (ST_W, -6.15, F), BP)
    walls.box((ST_W - t, -5.55, 0), (ST_W, ST_N + t, F), BP)
    walls.box((ST_W - t, -6.15, 0), (ST_W, -5.55, 1.95), BP)
    walls.box((ST_W - t, -6.15, 2.55), (ST_W, -5.55, F), BP)
    walls.box((ST_W, ST_N, 0), (ST_E + t, ST_N + t, F), BP)
    walls.box((ST_WI, ST_START, 0), (ST_WI + t, ST_S, F - 0.02), BP)
    walls.box((ST_WI, ST_S - t, 0), (ST_POST, ST_S, F - 0.02), BP)
    walls.box((ST_E, ST_S, F - 3 * RISER), (ST_E + t, ST_N, F), BP)
    # small timber window in the west wall (photo 13)
    for a, b in (((-6.15, 1.95), (-5.55, 1.99)), ((-6.15, 2.51), (-5.55, 2.55)), ((-6.15, 1.95), (-6.11, 2.55)), ((-5.59, 1.95), (-5.55, 2.55))):
        trim.box((ST_W - 0.012, a[0], a[1]), (ST_W + 0.006, b[0], b[1]), BK)
    for a, b in (((-6.11, 1.99), (-5.59, 2.05)), ((-6.11, 2.45), (-5.59, 2.51)), ((-6.11, 1.99), (-6.05, 2.51)), ((-5.65, 1.99), (-5.59, 2.51))):
        trim.box((ST_W - 0.13, a[0], a[1]), (ST_W - 0.09, b[0], b[1]), "MAT_Wood_DarkFrame")
    trim.face([(ST_W - 0.11, -6.05, 2.05), (ST_W - 0.11, -5.65, 2.05), (ST_W - 0.11, -5.65, 2.45), (ST_W - 0.11, -6.05, 2.45)], "MAT_Glass_FacadeTinted")
    walls.box((ST_W - t - 0.05, -6.15, 1.95), (ST_W - t, -5.55, 2.55), WH)
    # panel joints
    for zc in (1.30, 2.55):
        trim.box((ST_W, yf, zc - 0.003), (ST_W + 0.0025, ST_N, zc + 0.003), BK)
        trim.box((ST_WI - 0.0025, ST_START, zc - 0.003), (ST_WI, ST_S, zc + 0.003), BK)
        trim.box((ST_W, ST_N - 0.0025, zc + 0.55 - 0.003), (ST_E, ST_N, zc + 0.55 + 0.003), BK)
    for y in (-7.2, -6.3, -5.1, -4.2, -3.3):
        trim.box((ST_W, y - 0.003, 0), (ST_W + 0.0025, y + 0.003, F), BK)
        if ST_START < y < ST_S:
            trim.box((ST_WI - 0.0025, y - 0.003, 0), (ST_WI, y + 0.003, F), BK)
    for x in (-3.4, -2.4, -1.2, -0.3):
        trim.box((x - 0.003, ST_N - 0.0025, 0), (x + 0.003, ST_N, F), BK)
        if ST_WI < x < ST_POST - 0.1:
            trim.box((x - 0.003, ST_S, 0), (x + 0.003, ST_S + 0.0025, F), BK)
    trim.box((ST_WI - 0.012, ST_START - 0.012, 0), (ST_WI + 0.02, ST_START + 0.012, 3.2), BK)
    # stepped concrete skirting with black edge
    def skirt(axis, c, sgn, a, b, k, nxt):
        """axis: run direction; c wall plane; sgn into the stair; a,b run extent; k tread index; nxt next tread index."""
        z0, z1 = k * RISER, nxt * RISER + 0.10
        q = lambda s0, s1, d, za, zb, mat: trim.box(*((((s0, c, za), (s1, c + sgn * d, zb))) if axis == "x" else (((c, s0, za), (c + sgn * d, s1, zb)))), mat)
        q(a, b, 0.012, z0, z1, SK)
        q(a, b, 0.016, z1, z1 + 0.012, BK)
        q(a - 0.006, a + 0.006, 0.016, k * RISER + 0.10, z1 + 0.012, BK)
    for i in range(9):
        y = ST_START + GOING * i
        skirt("y", ST_W, 1, y, y + GOING, 2 + i, 3 + i)
        skirt("y", ST_WI, -1, y, y + GOING, 2 + i, 3 + i)
    skirt("y", ST_W, 1, yf, ST_START, 1, 2)
    d = (ST_WI - ST_W) * math.tan(math.radians(30))
    skirt("y", ST_W, 1, ST_S, ST_S + d, 11, 12)
    skirt("y", ST_W, 1, ST_S + d, ST_N, 12, 12.6)
    r = (ST_N - ST_S) * math.tan(math.radians(30))
    skirt("x", ST_N, -1, ST_W, ST_WI - r, 12, 13)
    skirt("x", ST_N, -1, ST_WI - r, ST_WI, 13, 14)
    for i in range(6):
        x = ST_WI + GOING * i
        skirt("x", ST_N, -1, x, x + GOING, 14 + i, 15 + i)
        skirt("x", ST_S, 1, x, x + GOING, 14 + i, 15 + i)
    skirt("x", ST_N, -1, ST_POST, ST_POST + r, 20, 21)
    skirt("x", ST_N, -1, ST_POST + r, ST_E, 21, 21.9)
    walls.obj("GEO_Stair_Walls", "COL_Architecture", z)

    # upper cladding above hall level: timber panels, black datum band, moss strip and slats (photos 11, 13, 14)
    up = Mesh()
    zt = F + CEIL_H
    up.box((ST_W - t, Y_G + 0.1, F), (ST_W, ST_N + t, zt), WD)
    up.box((ST_W, ST_N, F), (ST_E + t, ST_N + t, zt), WD)
    up.box((ST_E, ST_S + 0.16, F), (ST_E + t, ST_N, zt), WD)
    band = (F - 0.03, F + 0.19)
    up.box((ST_W, Y_G + 0.1, band[0]), (ST_W + 0.02, ST_N, band[1]), "MAT_Stone_Black")
    up.box((ST_W, ST_N - 0.02, band[0]), (ST_E, ST_N, band[1]), "MAT_Stone_Black")
    up.box((ST_E - 0.02, ST_S, band[0]), (ST_E, ST_N, band[1]), "MAT_Stone_Black")
    up.box((ST_E - 0.03, ST_S, F), (ST_E + t + 0.02, ST_S + 0.17, zt), "MAT_Column_Slate")
    for za in (1.22, 2.10):
        up.box((ST_E - 0.02, ST_S + 0.17, F + za), (ST_E, ST_N - 0.17, F + za + 0.20), "MAT_Column_Slate")
    for y in (-4.9, -3.7):
        up.box((ST_W, y - 0.012, F + 0.19), (ST_W + 0.003, y + 0.012, zt), BK)
    for x in (-2.7, -1.55):
        up.box((x - 0.012, ST_N - 0.003, F + 0.19), (x + 0.012, ST_N, zt), BK)
    for i in range(5):  # slats in both corners
        y = ST_N - 0.03 - i * 0.032
        up.box((ST_W, y - 0.018, F + 0.19), (ST_W + 0.022, y, zt), WD)
        up.box((ST_E - 0.022, y - 0.018, F + 0.19), (ST_E, y, zt), WD)
    up.box((ST_E - 0.002, -3.69, F + 1.52), (ST_E - 0.05, -3.58, F + 1.63), "MAT_Boiler_Red")  # fire call point
    up.box((ST_E - 0.050, -3.665, F + 1.565), (ST_E - 0.052, -3.605, F + 1.605), "MAT_Brand_White")
    up.obj("GEO_Stair_UpperCladding", "COL_Architecture", z)
    moss = Mesh()
    for x0, x1 in ((ST_W + 0.03, ST_W + 0.38), (ST_E - 0.38, ST_E - 0.03)):
        n, k = 5, 48
        import random
        r2 = random.Random(5)
        g = [[(x0 + (x1 - x0) * i / n, ST_N - 0.03 - (0.035 * r2.random() if 0 < i < n else 0), F + 0.2 + (CEIL_H - 0.2) * j / k) for i in range(n + 1)] for j in range(k + 1)]
        for j in range(k):
            for i in range(n):
                moss.face([g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j + 1][i]], "MAT_Wall_Moss", smooth=True)
        leaf_carpet(moss, (x0, ST_N - 0.05, F + 0.2), (x1 - x0, 0, 0), (0, 0, CEIL_H - 0.2), (0, -1, 0), 2600, 5 + int(x0 * 10), 0.68)
        for xs, s in ((x0, 1), (x1, -1)):
            pts = [(xs, ST_N - 0.03, F + 0.2), (xs, ST_N, F + 0.2), (xs, ST_N, zt), (xs, ST_N - 0.03, zt)]
            moss.face(pts if s < 0 else pts[::-1], "MAT_Wall_Moss")
    moss.obj("GEO_Stair_MossStrips", "COL_Decoration", z)
    trim.obj("GEO_Stair_Trim", "COL_Architecture", z)

    # railing (photos 09, 11, 14)
    m = Mesh()
    m.box((ST_WI, ST_S - t - 0.02, F - 0.02), (ST_POST + 0.03, ST_S + 0.02, F + 0.025), "MAT_Stone_Black")
    m.box((ST_WI - 0.02, Y_G + 0.1, F - 0.30), (ST_WI + t, ST_S + 0.02, F + 0.025), "MAT_Stone_Black")
    yr, xr = ST_S - 0.07, ST_WI + 0.07
    posts = [(ST_POST - 0.06, yr), (-2.05, yr), (xr, yr), (xr, -4.85), (xr, Y_G + 0.16)]
    for x, y in posts:
        m.box((x - 0.028, y - 0.028, F + 0.02), (x + 0.028, y + 0.028, F + 0.83), "MAT_Metal_DarkTube")
        m.box((x - 0.045, y - 0.045, F + 0.025), (x + 0.045, y + 0.045, F + 0.055), CH)
        m.cyl((x, y, F + 0.83), (x, y, F + 0.93), 0.014, "MAT_Metal_DarkTube", 10)
    ends = ((ST_POST + 0.04, yr), (xr, yr), (xr, Y_G + 0.13))
    for zc in (0.22, 0.38, 0.54, 0.70):
        m.tube([(x, y, F + zc) for x, y in ends], 0.0115, "MAT_Metal_DarkTube", 8)
    m.tube([(x + (0.05 if i == 0 else 0), y, F + 0.95) for i, (x, y) in enumerate(ends)], 0.027, "MAT_Wood_DarkFrame", 12)
    m.obj("GEO_Stair_Railing", "COL_Architecture", z)


# --------------------------------------------------------------------------- street level and facade
def vestibule():
    z, yg = "exterior", Y_GROUND_GLASS
    m = Mesh()
    xe = -1.05
    m.face([(ST_W, yg, 0.0), (ST_WI, yg, 0.0), (ST_WI, ST_START, 0), (ST_W, ST_START, 0)], "MAT_Stair_Granite")
    m.face([(ST_WI, yg, 0.0), (xe, yg, 0.0), (xe, -6.30, 0), (ST_WI, -6.30, 0)], FL)
    m.box((ST_WI + 0.15, -6.30, 0), (xe + 0.12, -6.18, 3.5), "MAT_Wall_Brick")
    m.box((xe, yg + 0.05, 0), (xe + 0.12, -6.30, 3.5), "MAT_Wall_Brick")
    m.box((ST_WI + 0.15, -6.312, 0), (xe, -6.30, 0.12), SK)
    m.box((xe - 0.012, yg + 0.05, 0), (xe, -6.30, 0.12), SK)
    m.obj("GEO_Vestibule", "COL_Architecture", z)
    m = Mesh()
    m.box((-2.35, yg + 0.12, 0), (-1.65, yg + 0.58, 0.014), "MAT_Plastic_Black")  # door mat, photo 16
    m.lathe((xe - 0.22, -6.52, 0), [(0.0, 0.0), (0.11, 0.0), (0.14, 0.44), (0.15, 0.46), (0.13, 0.46), (0.10, 0.03), (0.0, 0.03)], "MAT_Plastic_Black")
    m.obj("GEO_Vestibule_MatAndBin", "COL_Furniture", z)


def facade():
    z, yg = "exterior", Y_GROUND_GLASS
    x0, x1 = X_GAP + 0.06, FACADE_X[1]
    fg, ge, cr = "MAT_Facade_Graphite", "MAT_Facade_GreyEdge", "MAT_Facade_Cream"
    m = Mesh()
    cols = [BAY_X0 + BAY * i for i in range(5)]
    for x in cols:
        m.box((x - COL_W / 2, yg - 0.12, 0), (x + COL_W / 2, yg + 0.45, 3.45), fg)
        m.box((x - 0.17, Y_FASCIA + 0.25, 3.18), (x + 0.17, yg, 3.46), fg)  # canopy bracket beams
    m.box((x0, yg - 0.10, 3.10), (x1, yg + 0.35, 3.46), fg)
    m.box((x0, Y_FASCIA + 0.05, 3.44), (x1, yg, 3.50), "MAT_Facade_Soffit")
    m.box((x0, Y_FASCIA, 3.40), (x1, Y_FASCIA + 0.12, 3.52), ge)
    m.box((x0, Y_FASCIA + 0.02, 3.52), (x1, Y_FASCIA + 0.12, 3.92), cr)
    m.box((x0, Y_FASCIA, 3.92), (x1, Y_UPPER_GLASS + 0.05, 4.02), ge)
    # roof canopy
    m.box((x0, Y_ROOF_FASCIA, 7.77), (x1, Y_UPPER_GLASS + 0.4, 7.87), "MAT_Facade_Soffit")
    m.box((x0, Y_ROOF_FASCIA - 0.02, 7.75), (x1, Y_ROOF_FASCIA + 0.10, 7.97), fg)
    m.box((x0, Y_ROOF_FASCIA, 7.97), (x1, Y_ROOF_FASCIA + 0.10, 8.97), cr)
    m.box((x0, Y_ROOF_FASCIA - 0.03, 8.97), (x1, Y_UPPER_GLASS + 0.4, ROOF_TOP), ge)
    m.box((x0, Y_UPPER_GLASS - 0.05, UPPER_GLASS_TOP), (x1, Y_UPPER_GLASS + 0.3, 7.80), fg)
    for x in cols:
        m.box((x - 0.10, Y_ROOF_FASCIA - 0.035, 7.75), (x + 0.10, Y_ROOF_FASCIA, ROOF_TOP), fg)
        m.box((x - 0.16, Y_UPPER_GLASS + 0.02, 4.0), (x + 0.16, Y_UPPER_GLASS + 0.3, UPPER_GLASS_TOP), fg)
    m.box((x0, Y_UPPER_GLASS - 0.02, 4.0), (x0 + 0.12, Y_UPPER_GLASS + 0.3, UPPER_GLASS_TOP), fg)
    # roof; the light well beside the study room stays open
    wx0, wx1, wy0, wy1 = X_EBOX - X_WEST + 0.19, X_EBOX - X_WEST + 2.0, -8.60, -1.20
    for a, b in (((x0, Y_UPPER_GLASS + 0.4), (wx0, 0.0)), ((wx1, Y_UPPER_GLASS + 0.4), (x1, 0.0)), ((wx0, Y_UPPER_GLASS + 0.4), (wx1, wy0)), ((wx0, wy1), (wx1, 0.0)), ((FACADE_X[0], 0.0), (x1, Y_BACK))):
        m.box((*a, 7.87), (*b, 7.99), fg)
    m.obj("GEO_Facade_Structure", "COL_Exterior", z)
    m = Mesh()
    for s, e in ((FACADE_X[0], FACADE_X[0] + 0.12), (x1 - 0.12, x1)):
        m.box((s, Y_UPPER_GLASS + 0.05, STREET_Z), (e, Y_BACK, ROOF_TOP - 0.2), fg)
    m.box((FACADE_X[0] + 0.12, Y_BACK, STREET_Z), (x1 - 0.12, Y_BACK + 0.12, 7.99), fg)
    m.obj("GEO_Facade_EndWalls", "COL_Exterior", z, "unseen")

    # upper glazing: four 1.3 m sheets per bay with point fixings and one opening light per bay
    m, h = Mesh(), Mesh()
    zb, zt = 4.02, UPPER_GLASS_TOP
    y = Y_UPPER_GLASS
    g0 = x0 + 0.12
    n = round((x1 - g0) / 1.3)
    for i in range(n):
        a, b = g0 + (x1 - g0) * i / n, g0 + (x1 - g0) * (i + 1) / n
        m.face([(a + 0.004, y, zb), (b - 0.004, y, zb), (b - 0.004, y, zt), (a + 0.004, y, zt)], "MAT_Glass_FacadeTinted")
        for zc in (5.05, 6.15):
            h.box((a - 0.03, y - 0.02, zc - 0.03), (a + 0.03, y, zc + 0.03), CH)
        h.box((a - 0.004, y - 0.004, zb), (a + 0.004, y + 0.006, zt), BK)
        if i % 4 == 1:
            p, q, za, zc = a - 0.28, a + 0.34, 4.95, 6.32
            for f0, f1 in (((p, za), (q, za + 0.02)), ((p, zc - 0.02), (q, zc)), ((p, za), (p + 0.02, zc)), ((q - 0.02, za), (q, zc))):
                h.box((f0[0], y - 0.014, f0[1]), (f1[0], y - 0.002, f1[1]), "MAT_Brass" if f0 == (p, zc - 0.02) or f0 == (q - 0.02, za) else CH)
            for zc2 in (5.18, 6.1):
                h.box((p - 0.06, y - 0.03, zc2 - 0.05), (p + 0.07, y, zc2 + 0.05), CH)
    m.obj("GEO_Facade_UpperGlass", "COL_Exterior", z)
    h.obj("GEO_Facade_UpperGlassFixings", "COL_Exterior", z)

    # ground floor glazing of the academy bay
    m, h, b = Mesh(), Mesh(), Mesh()
    def pane(a, c, za, zc, mat=GC, my=yg):
        m.face([(a, my, za), (c, my, za), (c, my, zc), (a, my, zc)], mat)
    d0, d1, dm, dh = -2.86, -1.20, -2.03, 2.10
    pane(ST_W, -2.90, 0.02, 3.10)
    pane(-1.19, -1.0, 0.02, 3.10)
    pane(d0, dm - 0.005, 0.015, dh)
    pane(dm + 0.005, d1, 0.015, dh)
    pane(d0, d1, dh + 0.01, 3.10)
    for x in (-2.895, d0, d1, -1.0):
        m.box((x - 0.005, yg - 0.008, 0), (x + 0.005, yg + 0.008, 3.10), GE)
    for x, s in ((d0, 1), (d1, -1)):
        for za, zc in ((dh - 0.05, dh + 0.06), (0.005, 0.06)):
            h.box((x, yg - 0.025, za), (x + s * 0.19, yg + 0.025, zc), CH)
        h.box((dm + (-0.18 if s > 0 else 0.01), yg - 0.025, 0.005), (dm + (-0.01 if s > 0 else 0.18), yg + 0.025, 0.06), CH)
        hx = dm - s * 0.09
        for yy in (-0.07, 0.07):
            h.tube([(hx, yg + yy, 0.72), (hx, yg + yy, 1.38)], 0.016, CH, 12)
            for zc in (0.86, 1.24):
                h.tube([(hx, yg + yy, zc), (hx, yg, zc)], 0.009, CH, 8)
    b.decal((d0, yg - 0.004, dh + 0.06), (1, 0, 0), d1 - d0, 0.94, "MAT_Brand_EntranceBanner")
    for a, c, u in ((d0, dm - 0.005, (0, 10)), (dm + 0.005, d1, (10, 0))):
        b.decal((a, yg - 0.004, 1.02), (1, 0, 0), c - a, 0.20, "MAT_Brand_Chevron", u=u)
    b.decal((-2.66, yg - 0.006, 1.32), (1, 0, 0), 0.42, 0.50, "MAT_Sign_Hours")
    # WC doors beside the entrance (public toilets, photo 12 / 15)
    for a, mat in ((-0.95, "MAT_Sign_WCDoorA"), (1.02, "MAT_Sign_WCDoorE")):
        b.decal((a, yg - 0.004, 0.34), (1, 0, 0), 0.84, 1.75, mat)
        pane(a, a + 0.84, 0.02, 0.34, GF)
        for x in (a, a + 0.84):
            m.box((x - 0.004, yg - 0.006, 0), (x + 0.004, yg + 0.006, 3.1), GE)
        h.tube([(a + 0.10, yg - 0.06, 0.78), (a + 0.10, yg - 0.06, 1.36)], 0.014, CH, 10)
        for zc in (0.34, 1.05, 1.82):
            h.box((a + 0.78, yg - 0.02, zc - 0.04), (a + 0.90, yg + 0.02, zc + 0.04), CH)
    for x in (-1.12, -0.75, -0.36, -0.01, 0.90, 1.21, 1.58):  # round black vents near the top of the glass (photo 12)
        h.cyl((x, yg - 0.012, 2.96), (x, yg + 0.004, 2.96), 0.045, BK, 20)
    pane(-1.0, 0.15, 2.10, 3.10, GF)
    pane(-0.11, 0.15, 0.02, 2.10, GF)
    pane(0.85, 5.35 - 3.45, 2.10, 3.10, GF)
    pane(0.85, 1.02, 0.02, 2.10, GF)
    pane(1.86, 1.90, 0.02, 2.10, GF)
    m.obj("GEO_Entrance_Glass", "COL_Exterior", z)
    h.obj("GEO_Entrance_Hardware", "COL_Exterior", z)
    b.obj("GEO_Entrance_Branding", "COL_Branding", z)
    m = Mesh()
    m.box((-0.93, yg + 0.10, 0), (0.15, yg + 0.2, 3.1), "MAT_Column_Slate")
    m.box((0.85, yg + 0.10, 0), (1.90, yg + 0.2, 3.1), "MAT_Column_Slate")
    m.obj("GEO_Wc_Backing", "COL_Exterior", z, "unseen")

    # neighbouring units: neutral shop glazing, third-party brands are intentionally not reproduced
    m = Mesh()
    for a, c in ((1.90, BAY_X0 + 2 * BAY - COL_W / 2), (BAY_X0 + 2 * BAY + COL_W / 2, BAY_X0 + 3 * BAY - COL_W / 2), (BAY_X0 + 3 * BAY + COL_W / 2, x1 - 0.35)):
        n = max(2, round((c - a) / 1.3))
        for i in range(n):
            p, q = a + (c - a) * i / n, a + (c - a) * (i + 1) / n
            m.face([(p, yg, 0.02), (q, yg, 0.02), (q, yg, 3.1), (p, yg, 3.1)], "MAT_Glass_FacadeTinted")
            m.box((q - 0.005, yg - 0.008, 0), (q + 0.005, yg + 0.008, 3.1), GE)
    m.obj("GEO_Neighbours_Glazing", "COL_Exterior", z, "simplified")
    western_neighbour()

    facade_sign()
    entrance_surroundings()


def western_neighbour():
    """Separate building left of the academy: closer to the street, slightly lower, a joint in between (photo 12).

    Only its right-hand end is visible in the photo; the rest is a plain continuation. Its shop branding is not reproduced.
    """
    z = "exterior"
    fg, ge, cr, tint = "MAT_Facade_Graphite", "MAT_Facade_GreyEdge", "MAT_Facade_Cream", "MAT_Glass_FacadeTinted"
    x0, xg, dy, dz = FACADE_X[0], NEIGHBOUR["glass_x"], NEIGHBOUR["dy"], NEIGHBOUR["dz"]
    xe = X_GAP - 0.02
    yf, yu, yg = Y_FASCIA + dy, Y_UPPER_GLASS + dy, Y_GROUND_GLASS + dy
    m = Mesh()
    m.box((x0, yf + 0.05, 3.44 + dz), (xe, yg, 3.50 + dz), "MAT_Facade_Soffit")
    m.box((x0, yf, 3.40 + dz), (xe, yf + 0.12, 3.52 + dz), ge)
    m.box((x0, yf + 0.02, 3.52 + dz), (xe - 0.02, yf + 0.12, 3.92 + dz), cr)
    m.box((x0, yf, 3.92 + dz), (xe, yu + 0.05, 4.02 + dz), ge)
    m.box((xe - 0.14, yf + 0.12, 3.40 + dz), (xe, yu + 0.9, 3.52 + dz), ge)  # fascia returns into the joint
    m.box((xe - 0.14, yf + 0.12, 3.52 + dz), (xe - 0.02, yu + 0.9, 3.92 + dz), cr)
    m.box((x0, yg - 0.10, 3.10 + dz), (xg, yg + 0.35, 3.46 + dz), fg)
    m.box((xg - 0.32, yg - 0.12, 0), (xg, Y_GROUND_GLASS + 0.45, 3.46 + dz), fg)
    m.box((x0, yg - 0.12, 0), (x0 + 0.35, yg + 0.45, 3.46 + dz), fg)
    m.box((xg - 0.56, yf + 0.25, 3.18 + dz), (xg - 0.22, yg, 3.46 + dz), fg)
    # flat roof edge shared with the academy, dark wall behind the joint
    m.box((x0, Y_ROOF_FASCIA, 7.77), (X_GAP, Y_UPPER_GLASS + 0.4, 7.87), "MAT_Facade_Soffit")
    m.box((x0, Y_ROOF_FASCIA - 0.02, 7.75), (X_GAP, Y_ROOF_FASCIA + 0.10, 7.97), fg)
    m.box((x0, Y_ROOF_FASCIA, 7.97), (X_GAP, Y_ROOF_FASCIA + 0.10, 8.97), cr)
    m.box((x0, Y_ROOF_FASCIA - 0.03, 8.97), (X_GAP, Y_UPPER_GLASS + 0.4, ROOF_TOP), ge)
    m.box((X_GAP, Y_ROOF_FASCIA + 0.12, 7.79), (X_GAP + 0.06, Y_UPPER_GLASS + 0.4, 7.95), "MAT_Trim_Black")
    m.box((x0, Y_UPPER_GLASS + 0.4, 7.87), (X_GAP + 0.06, 0.0, 7.99), fg)
    m.box((x0, yu - 0.05, UPPER_GLASS_TOP + dz), (xg + 0.02, yu + 0.3, 7.77), fg)
    m.box((xg - 0.10, yu + 0.3, UPPER_GLASS_TOP + dz), (xg + 0.02, Y_UPPER_GLASS + 0.3, 7.77), fg)
    m.box((xg, Y_UPPER_GLASS + 0.12, 0), (X_GAP + 0.08, Y_UPPER_GLASS + 0.2 + 1.2, 7.77), "MAT_Trim_Black")
    m.obj("GEO_NeighbourWest_Structure", "COL_Exterior", z, "simplified")
    m, h = Mesh(), Mesh()
    zb, zt = 4.02 + dz, UPPER_GLASS_TOP + dz
    n = round((xg - x0) / 1.53)
    for i in range(n):
        a, b = xg - (xg - x0) * (i + 1) / n, xg - (xg - x0) * i / n
        m.face([(a + 0.004, yu, zb), (b - 0.004, yu, zb), (b - 0.004, yu, zt), (a + 0.004, yu, zt)], tint)
        h.box((a - 0.004, yu - 0.004, zb), (a + 0.004, yu + 0.006, zt), BK)
    m.face([(xg, yu, zb), (xg, Y_UPPER_GLASS + 0.1, zb), (xg, Y_UPPER_GLASS + 0.1, zt), (xg, yu, zt)], tint)
    h.box((xg - 0.012, yu - 0.006, zb), (xg + 0.006, yu + 0.012, zt), BK)
    h.box((xg - 0.004, yu + 0.60, zb), (xg + 0.004, yu + 0.62, zt), BK)
    a, c = x0 + 0.35, xg - 0.32
    for i in range(n):
        p, q = a + (c - a) * i / n, a + (c - a) * (i + 1) / n
        m.face([(p, yg, 0.02), (q, yg, 0.02), (q, yg, 3.1 + dz), (p, yg, 3.1 + dz)], tint)
        h.box((q - 0.005, yg - 0.008, 0), (q + 0.005, yg + 0.008, 3.1 + dz), GE)
    m.obj("GEO_NeighbourWest_Glass", "COL_Exterior", z, "simplified")
    h.obj("GEO_NeighbourWest_Joints", "COL_Exterior", z, "simplified")


def facade_sign():
    """Raised iTlive letters on the lower fascia (photo 12)."""
    u, x, z0, y = 0.527, -3.00, 3.45, Y_FASCIA
    m = Mesh()
    m.box((x - 0.10, y - 0.03, 3.42), (x + 3.72 * u, y + 0.03, 3.96), "MAT_Facade_Graphite")
    k = logo.wordmark(0.20)
    for part, mat in (("it", "MAT_Brand_Red"), ("live", "MAT_Brand_White"), ("dot", "MAT_Brand_Red")):
        for p in k[part]:
            pts = [(x + a * u, z0 + b * u) for a, b in p]
            f, r = y - 0.13, y - 0.03
            m.face([(a, f, b) for a, b in pts], mat)
            for i in range(len(pts)):
                a, b = pts[i], pts[(i + 1) % len(pts)]
                m.face([(b[0], f, b[1]), (a[0], f, a[1]), (a[0], r, a[1]), (b[0], r, b[1])], mat)
    m.obj("GEO_Facade_Sign_iTlive", "COL_Branding", "exterior")


def entrance_surroundings():
    z = "exterior"
    x0, x1 = FACADE_X
    m = Mesh()
    for i in range(3):
        y = Y_PORCH - 0.32 * i
        top = -0.16 * i
        m.box((-4.62, y, top - 0.16), (x1, Y_GROUND_GLASS + 0.02 if i == 0 else y + 0.34, top - 0.03), "MAT_Stone_Black")
        m.box((-4.62, y - 0.012, top - 0.03), (x1, Y_GROUND_GLASS if i == 0 else y + 0.32, top), "MAT_Stair_Granite")
    m.face([(-3.0, Y_PORCH + 0.02, 0.003), (-1.0, Y_PORCH + 0.02, 0.003), (-1.0, Y_GROUND_GLASS, 0.003), (-3.0, Y_GROUND_GLASS, 0.003)], FL)
    # planter blocks and pylon left of the steps (photo 12)
    m.box((-5.25, -11.55, STREET_Z), (-4.60, -10.55, 0.02), "MAT_Stair_Granite")
    m.box((-5.02, -10.60, 0.0), (-4.38, -8.35, 0.42), "MAT_Stair_Granite")
    m.box((-4.98, -10.05, 0.42), (-4.42, -9.62, 0.76), "MAT_Brand_White")
    for i in range(3):  # neighbouring porch, simplified
        m.box((x0, Y_PORCH - 0.32 * i, STREET_Z), (-5.25, Y_GROUND_GLASS, -0.16 * i), "MAT_Stair_Granite")
    m.box((-5.30, -8.02, 0), (-5.05, -7.70, 3.10), "MAT_Wall_Moss")
    m.obj("GEO_Porch", "COL_Exterior", z)
    m = Mesh()
    leaf_carpet(m, (-5.30, -8.02, 0), (0.25, 0, 0), (0, 0, 3.1), (0, -1, 0), 1500, 1, 0.8)
    m.obj("GEO_Porch_MossLeaves", "COL_Decoration", z)
    m = Mesh()
    m.box((-0.29, -0.06, 0.0), (0.29, 0.06, 1.92), "MAT_Trim_Black")
    m.decal((-0.29, -0.064, 0.45), (1, 0, 0), 0.58, 1.45, "MAT_Brand_Pylon")
    m.obj("GEO_Pylon", "COL_Branding", z, loc=(-5.04, -9.25, 0.42), rot=8)
    # lettering on the column between the two public toilet doors
    text_column("XOJATXONA", 0.50, Y_GROUND_GLASS - 0.125, 2.55, 0.241, z)
    text_column("A", -0.53, Y_GROUND_GLASS - 0.02, 2.13, 0, z, "GEO_Wc_Letter_A", 0.225)
    text_column("E", 1.44, Y_GROUND_GLASS - 0.02, 2.13, 0, z, "GEO_Wc_Letter_E", 0.225)

    m = Mesh()
    m.face([(x0 - 6, -16.3, STREET_Z), (x1 + 6, -16.3, STREET_Z), (x1 + 6, -11.0, STREET_Z), (x0 - 6, -11.0, STREET_Z)], "MAT_Ground_Paver")
    n = int((x1 - x0 + 12) / 0.085)
    for i in range(n):  # soldier course of kerb bricks
        x = x0 - 6 + 0.085 * i
        m.box((x + 0.004, -16.62, STREET_Z - 0.10), (x + 0.081, -16.3, STREET_Z + 0.015), "MAT_Ground_CurbBrick", "b")
    m.box((x0 - 6, -16.64, STREET_Z - 0.4), (x1 + 6, -16.28, STREET_Z), "MAT_Ground_Asphalt", "b")
    m.face([(x0 - 30, -60, STREET_Z - 0.06), (x1 + 30, -60, STREET_Z - 0.06), (x1 + 30, -17.95, STREET_Z - 0.06), (x0 - 30, -17.95, STREET_Z - 0.06)], "MAT_Ground_Asphalt")
    m.face([(x0 - 30, -17.95, STREET_Z - 0.55), (x1 + 30, -17.95, STREET_Z - 0.55), (x1 + 30, -16.6, STREET_Z - 0.55), (x0 - 30, -16.6, STREET_Z - 0.55)], "MAT_Ground_Asphalt")
    m.face([(x0 - 30, Y_BACK + 0.1, -0.02), (x1 + 30, Y_BACK + 0.1, -0.02), (x1 + 30, 60, -0.02), (x0 - 30, 60, -0.02)], "MAT_Ground_Asphalt")
    m.obj("GEO_Street_Paving", "COL_Exterior", z)
    m = Mesh()
    for i in range(int((x1 - x0 + 12) / 0.13)):  # steel grate over the irrigation ditch
        x = x0 - 6 + 0.13 * i
        m.box((x, -17.95, STREET_Z - 0.07), (x + 0.055, -16.74, STREET_Z - 0.03), "MAT_Metal_Galvanised")
    for y in (-17.95, -17.35, -16.80):
        m.box((x0 - 6, y, STREET_Z - 0.10), (x1 + 6, y + 0.05, STREET_Z - 0.031), "MAT_Metal_Galvanised")
    m.obj("GEO_Street_Grate", "COL_Exterior", z)
    # neutral context volumes: only there so that glass has something plausible to reflect / look at; never exported
    for n, y0, y1, h, mat in (("North", 34, 44, 4.6, "MAT_Wall_White"), ("South", -58, -48, 6.5, "MAT_Facade_Soffit")):
        c = Mesh()
        for i in range(9):
            a = x0 - 40 + 12 * i
            c.box((a, y0 + (i * 37 % 5) * 0.8, -0.6), (a + 10.5, y1, h * (0.55 + (i * 53 % 7) / 14)), mat)
        c.obj(f"GEO_Context_{n}", "COL_Exterior", "context", "unseen")
    m = Mesh()  # street lamp, photo 15
    lx, ly = 9.4, -17.2
    m.cyl((lx, ly, STREET_Z), (lx, ly, 3.2), 0.085, "MAT_Metal_Galvanised", 16)
    m.cyl((lx, ly, 3.2), (lx, ly, 6.6), 0.055, "MAT_Metal_Galvanised", 14)
    m.tube([(lx, ly, 6.6), (lx, ly - 0.05, 7.2), (lx, ly - 0.35, 7.7), (lx, ly - 0.9, 7.95), (lx, ly - 1.5, 8.0)], 0.035, "MAT_Metal_Galvanised", 10)
    m.box((lx - 0.09, ly - 1.95, 7.96), (lx + 0.09, ly - 1.45, 8.03), "MAT_Metal_Galvanised")
    m.obj("GEO_Street_Lamp", "COL_Exterior", z)


def text_column(text, xc, y, base, step, zone, name="GEO_Column_Lettering", cap=0.208):
    """Stacked gold serif italic capitals (photos 12, 15); base = baseline of the first one, cap = capital height."""
    s = cap / max(b for f in glyph("X", 1.0, "timesbi.ttf") for _, b, _ in f)
    m = Mesh()
    for i, ch in enumerate(text):
        z0 = base - step * i
        for f in glyph(ch, s, "timesbi.ttf", 0.010):
            m.face([(xc + a, y - d, z0 + b) for a, b, d in f], "MAT_Sign_Gold")
    m.obj(name, "COL_Branding", zone)


def create_architecture():
    slabs()
    partitions()
    back_rooms()
    with turned(EAST):
        study_shell()
    with turned(WEST):
        kitchen_shell()
    staircase()
    vestibule()
    facade()
