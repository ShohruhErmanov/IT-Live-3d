"""Furniture of the rooms and the hall that were filmed on 25 December 2026 (docs/3D_RECONSTRUCTION/FURNITURE_REFERENCE.md).

Kinds and counts follow the videos, positions are estimated. Chairs that stood on the tables after cleaning are placed on the floor.
Not reproduced on purpose: people, personal bags, New Year decorations, rubbish, readable screens and papers.
"""
import math
import random

from create_architecture import Wall, moss_tuft
from create_furniture import bottle, cantilever_chair, curtain, cushion, laptop, leafy_plant, outlet, plastic_chair, split_ac, table
from itla_lib.geo import Mesh, place, trs
from itla_lib.plan import *  # noqa: F403

STEEL, WHITE, BLACK, CHROME = "MAT_Metal_BlackSteel", "MAT_Plastic_White", "MAT_Plastic_Black", "MAT_Metal_Chrome"
FUR, ELE, DEC = "COL_Furniture", "COL_Electronics", "COL_Decoration"


# ------------------------------------------------------------------ pieces; all face -Y with the origin on the floor
def whiteboard_on_wheels():
    m = Mesh()
    m.box((-0.60, -0.012, 0.92), (0.60, 0.012, 1.86), WHITE)
    m.box((-0.575, -0.014, 0.945), (0.575, -0.012, 1.835), "MAT_Table_WhiteGloss")
    m.box((-0.30, -0.06, 0.905), (0.30, 0.0, 0.92), "MAT_Laptop_Grey")
    for x in (-0.66, 0.66):
        m.box((x - 0.022, -0.022, 0.09), (x + 0.022, 0.022, 1.42), WHITE)
        m.box((x - 0.022, -0.30, 0.05), (x + 0.022, 0.30, 0.09), WHITE)
        m.box((min(x, x * 0.9), -0.015, 1.375), (max(x, x * 0.9), 0.015, 1.405), WHITE)
        for y in (-0.27, 0.27):
            m.cyl((x - 0.012, y, 0.027), (x + 0.012, y, 0.027), 0.027, BLACK, 12)
    m.box((-0.64, -0.015, 0.30), (0.64, 0.015, 0.33), WHITE)
    return m


def easel_board():
    """White board on a yellow tripod (v02/21)."""
    m = Mesh()
    m.box((-0.50, -0.055, 0.98), (0.50, -0.035, 1.66), "MAT_Laptop_Grey")
    m.box((-0.485, -0.057, 0.995), (0.485, -0.055, 1.645), "MAT_Table_WhiteGloss")
    for x, y in ((-0.36, -0.20), (0.36, -0.20), (0.0, 0.34)):
        m.tube([(x * 0.12, 0.0, 1.70), (x, y, 0.0)], 0.014, "MAT_Plastic_Yellow", 8)
    m.box((-0.05, -0.03, 1.66), (0.05, 0.02, 1.73), BLACK)
    m.box((-0.42, -0.075, 0.965), (0.42, -0.03, 0.98), BLACK)
    return m


def television(w=1.10, h=0.63):
    """Wall mounted, back at y = 0, centred on the origin."""
    m = Mesh()
    m.box((-w / 2, -0.075, -h / 2), (w / 2, -0.03, h / 2), BLACK)
    m.box((-w / 2 + 0.012, -0.0765, -h / 2 + 0.018), (w / 2 - 0.012, -0.075, h / 2 - 0.012), "MAT_Screen_Off")
    m.box((-0.25, -0.03, -0.18), (0.25, 0.0, 0.18), STEEL)
    m.tube([(0.12, -0.04, -h / 2), (0.13, -0.02, -h / 2 - 0.3), (0.10, -0.012, -h / 2 - 0.62)], 0.004, BLACK, 6)
    return m


def tv_bracket():
    m = Mesh()
    for z in (-0.09, 0.09):
        m.box((-0.30, -0.02, z - 0.02), (0.30, -0.005, z + 0.02), STEEL)
    for x in (-0.30, 0.285):
        m.box((x, -0.02, -0.11), (x + 0.015, -0.005, 0.11), STEEL)
    for x in (-0.16, 0.14):
        m.box((x, -0.04, -0.22), (x + 0.03, -0.02, 0.22), STEEL)
    return m


def office_chair():
    """Executive chair behind the desk (v04/70)."""
    from mathutils import Matrix

    m, L = Mesh(), "MAT_Chair_BlackLeather"
    for i in range(5):
        a = math.radians(90 + 72 * i)
        x, y = 0.30 * math.cos(a), 0.30 * math.sin(a)
        m.tube([(0, 0, 0.11), (x, y, 0.075)], 0.020, BLACK, 8)
        m.cyl((x - 0.02, y, 0.028), (x + 0.02, y, 0.028), 0.028, BLACK, 10)
    m.cyl((0, 0, 0.10), (0, 0, 0.42), 0.028, CHROME, 12)
    m.merge(cushion(0.54, 0.52, 0.11, 0.10, L), trs((0, 0, 0.42)))
    m.merge(cushion(0.52, 0.72, 0.10, 0.12, L), Matrix.Translation((0, 0.27, 0.86)) @ Matrix.Rotation(math.radians(80), 4, "X"))
    for x in (-0.29, 0.29):
        m.tube([(x * 0.9, 0.16, 0.46), (x, 0.14, 0.66), (x, -0.16, 0.66), (x * 0.9, -0.18, 0.46)], 0.018, BLACK, 8)
    return m


def bench(length=1.80, depth=0.54):
    """Tufted bench with short metal legs (v01/21, v10/47). Front faces -Y."""
    m, L = Mesh(), "MAT_Leather_Burgundy"
    m.box((-length / 2, -depth / 2, 0.12), (length / 2, depth / 2, 0.36), L)
    n, d = 8, 2
    w, q = length / n, depth / d
    for i in range(n):
        for j in range(d):
            m.merge(cushion(w, q, 0.09, 0.035, L, 2), trs((-length / 2 + w * (i + 0.5), -depth / 2 + q * (j + 0.5), 0.355)))
    for x in (-length / 2 + 0.08, length / 2 - 0.08):
        for y in (-depth / 2 + 0.05, depth / 2 - 0.05):
            m.tube([(x, y, 0.12), (x + math.copysign(0.025, x), y + math.copysign(0.015, y), 0.0)], 0.013, CHROME, 8)
    return m


def black_cooler():
    m = Mesh()
    m.box((-0.15, -0.16, 0.02), (0.15, 0.16, 1.00), BLACK)
    m.box((-0.145, -0.163, 0.47), (0.145, -0.16, 0.90), "MAT_Screen_Off")
    m.box((-0.12, -0.235, 0.47), (0.12, -0.16, 0.49), STEEL)
    for x in (-0.05, 0.05):
        m.cyl((x, -0.16, 0.72), (x, -0.205, 0.72), 0.014, CHROME, 10)
        m.lathe((x, -0.20, 0.49), [(0, 0), (0.026, 0), (0.034, 0.085), (0.030, 0.085), (0.022, 0.01), (0, 0.01)], WHITE, 12)
    bottle(m, (0, 0, 1.00), 0.135, 0.38)
    return m


def column_ac():
    """Floor standing round air conditioner in the recess (v10/38)."""
    m = Mesh()
    m.lathe((0, 0, 0), [(0, 0), (0.21, 0), (0.21, 0.06), (0.195, 0.08), (0.195, 1.72), (0.21, 1.74), (0.21, 1.80), (0, 1.80)], "MAT_AC_Column", 28)
    for k in range(-3, 4):
        a = math.radians(-90 + k * 5.5)
        x, y = 0.197 * math.cos(a), 0.197 * math.sin(a)
        m.box((x - 0.004, y - 0.004, 0.75), (x + 0.004, y + 0.004, 1.62), BLACK)
    return m


def extinguisher():
    m, R = Mesh(), "MAT_Boiler_Red"
    m.lathe((0, 0, 0), [(0, 0), (0.075, 0), (0.08, 0.02), (0.08, 0.36), (0.055, 0.42), (0.025, 0.44), (0, 0.44)], R, 20)
    m.cyl((0, 0, 0.44), (0, 0, 0.49), 0.018, BLACK, 10)
    m.box((-0.012, -0.10, 0.49), (0.012, 0.03, 0.505), STEEL)
    m.tube([(0.02, 0, 0.47), (0.09, -0.02, 0.42), (0.095, -0.02, 0.20)], 0.011, BLACK, 8)
    m.decal((-0.05, -0.0805, 0.14), (1, 0, 0), 0.10, 0.14, "MAT_Brand_White")
    return m


def wire_basket(mat=BLACK):
    m = Mesh()
    m.lathe((0, 0, 0), [(0, 0.004), (0.10, 0.004), (0.13, 0.30), (0.137, 0.30), (0.137, 0.31), (0.125, 0.31), (0.095, 0.012), (0, 0.012)], mat, 20)
    return m


def kit_shelf():
    """Open black frame with white boards, robot kits and trays (v02/60)."""
    m = Mesh()
    W, D, H = 0.95, 0.34, 1.95
    for x in (-W / 2, W / 2 - 0.03):
        for y in (-D / 2, D / 2 - 0.03):
            m.box((x, y, 0), (x + 0.03, y + 0.03, H), STEEL)
    for z in (0.12, 0.58, 1.04, 1.50, H):
        m.box((-W / 2, -D / 2, z - 0.02), (W / 2, D / 2, z), "MAT_Table_WhiteGloss")
        m.box((-W / 2, -D / 2, z - 0.045), (W / 2, -D / 2 + 0.02, z - 0.02), STEEL)
    m.box((-0.30, -0.12, H), (0.34, 0.12, H + 0.05), "MAT_Cardboard")
    robot(m, (0.05, 0.0, 1.50), "MAT_Plastic_Yellow")
    robot(m, (0.30, 0.0, 1.50), "MAT_Plastic_Yellow")
    tray(m, (0.18, 0, 1.04), 0.40, 0.28)
    for i in range(5):
        m.box((-0.05, -0.13, 0.58 + i * 0.052), (0.40, 0.13, 0.625 + i * 0.052), WHITE)
    tray(m, (-0.18, 0, 0.12), 0.40, 0.28)
    return m


def tray(m, at, w=0.42, d=0.30, h=0.075, mat="MAT_Plastic_Blue"):
    x, y, z = at
    m.box((x - w / 2, y - d / 2, z), (x + w / 2, y + d / 2, z + 0.008), mat)
    for a, b in (((x - w / 2, y - d / 2), (x + w / 2, y - d / 2 + 0.01)), ((x - w / 2, y + d / 2 - 0.01), (x + w / 2, y + d / 2)), ((x - w / 2, y - d / 2), (x - w / 2 + 0.01, y + d / 2)), ((x + w / 2 - 0.01, y - d / 2), (x + w / 2, y + d / 2))):
        m.box((*a, z), (*b, z + h), mat)


def bricks(m, at, w, d, n, seed):
    """Loose building bricks inside a tray."""
    r = random.Random(seed)
    for _ in range(n):
        x, y = at[0] + r.uniform(-w, w), at[1] + r.uniform(-d, d)
        a, b, h = r.choice((0.016, 0.032, 0.048)), 0.016, r.choice((0.010, 0.019))
        z = at[2] + r.uniform(0, 0.03)
        m.box((x - a / 2, y - b / 2, z), (x + a / 2, y + b / 2, z + h), r.choice(("MAT_Plastic_Green", "MAT_Plastic_Yellow", "MAT_Brand_White", "MAT_Plastic_Red", "MAT_Plastic_Blue", "MAT_Laptop_Grey")))


def robot(m, at, mat="MAT_Plastic_Green"):
    """Small wheeled robot made of building bricks."""
    x, y, z = at
    for dx in (-0.055, 0.055):
        for dy in (-0.05, 0.05):
            m.cyl((x + dx, y + dy - 0.008, z + 0.028), (x + dx, y + dy + 0.008, z + 0.028), 0.028, BLACK, 12)
    m.box((x - 0.075, y - 0.035, z + 0.028), (x + 0.075, y + 0.035, z + 0.052), "MAT_Laptop_Grey")
    m.box((x - 0.045, y - 0.032, z + 0.052), (x + 0.035, y + 0.032, z + 0.092), mat)
    m.box((x - 0.030, y - 0.020, z + 0.092), (x + 0.010, y + 0.020, z + 0.108), WHITE)


def oak_shelf():
    """Shelving with oak doors, laptops on the boards (v06/21)."""
    m, O, S = Mesh(), "MAT_Wood_Oak", "MAT_Wood_ShelfBrown"
    W, D, H = 0.92, 0.34, 1.95
    for x in (-W / 2 - 0.02, W / 2):
        for y in (-D / 2, D / 2 - 0.02):
            m.box((x, y, 0), (x + 0.02, y + 0.02, H), STEEL)
    m.box((-W / 2, -D / 2, 0.10), (W / 2, D / 2, 0.12), O)
    m.box((-W / 2, D / 2 - 0.015, 0.12), (W / 2, D / 2, 0.72), S)
    for k in (-1, 1):
        m.box((min(0.004 * k, k * W / 2), -D / 2 - 0.018, 0.10), (max(0.004 * k, k * W / 2), -D / 2, 0.72), O)
        m.box((k * 0.05 - 0.006, -D / 2 - 0.035, 0.42), (k * 0.05 + 0.006, -D / 2 - 0.018, 0.64), BLACK)
        m.box((min(k * W / 2, k * (W / 2 - 0.018)), -D / 2, 0.12), (max(k * W / 2, k * (W / 2 - 0.018)), D / 2, H), S)
    m.box((-0.009, -D / 2, 0.72), (0.009, D / 2, H), S)
    for z in (0.72, 1.12, 1.53, H):
        m.box((-W / 2, -D / 2, z), (W / 2, D / 2, z + 0.018), S)
    for z, xs in ((0.738, (0.23,)), (1.138, (-0.23, 0.23)), (1.548, (-0.23, 0.23))):
        for x in xs:
            for i in range(5 if z < 1.5 else 3):
                m.box((x - 0.165, -0.13, z + i * 0.024), (x + 0.165, 0.11, z + i * 0.024 + 0.018), "MAT_Laptop_Grey" if i % 3 == 2 else BLACK)
    return m


def cable_heap(seed):
    r = random.Random(seed)
    m = Mesh()
    for _ in range(9):
        p, a = [(r.uniform(-0.1, 0.1), r.uniform(-0.25, 0.25), 0.006)], r.uniform(0, 6.28)
        for _ in range(9):
            a += r.uniform(-1.1, 1.1)
            x, y = p[-1][0] + 0.055 * math.cos(a), p[-1][1] + 0.055 * math.sin(a)
            p.append((max(-0.2, min(0.2, x)), max(-0.4, min(0.4, y)), r.uniform(0.005, 0.03)))
        m.tube(p, 0.0045, BLACK, 5)
    for _ in range(5):
        x, y = r.uniform(-0.15, 0.15), r.uniform(-0.3, 0.3)
        m.box((x - 0.055, y - 0.025, 0), (x + 0.055, y + 0.025, 0.03), BLACK)
    return m


# ------------------------------------------------------------------ rooms
class Kit:
    """Shared mesh data, so that every kind of furniture is modelled and exported once."""

    def __init__(self):
        self.table = table(0.60, 1.20).data("ME_Table_White_120")
        self.long = table(0.60, 1.30).data("ME_Table_White_130")
        self.dark = cantilever_chair().data("ME_Chair_Sled_Dark")
        self.chrome = cantilever_chair(CHROME).data("ME_Chair_Sled_Chrome")
        self.grey = cantilever_chair(STEEL, "MAT_Fabric_Dark", "MAT_Fabric_Grey").data("ME_Chair_Sled_Fabric")
        self.yellow = plastic_chair("MAT_Plastic_Yellow").data("ME_Chair_Plastic_Yellow_B")
        self.board = whiteboard_on_wheels().data("ME_Whiteboard_Wheels")
        self.tv = television().data("ME_Television")
        self.bracket = tv_bracket().data("ME_TV_Bracket")
        self.ac = split_ac().data("ME_SplitAC")
        self.laptop = laptop().data("ME_Laptop_Open_B")
        self.r = random.Random(25)

    def chairs(self, room, zone, kind, rows, start=1):
        for i, (x, y, a) in enumerate(rows):
            r = self.r
            place(kind, f"GEO_{room}_Chair_{i + start:02d}", FUR, zone, loc=(x + r.uniform(-0.02, 0.02), y + r.uniform(-0.02, 0.02), F), rot=a + r.uniform(-5, 5))


def claude(k):
    z, (x0, x1, y0, y1) = "rooms-south", CLAUDE
    ys = [-3.90 - 1.20 * i for i in range(4)]
    chairs = []
    for n, x in (("E", 5.72), ("W", 4.52)):  # two long rows; people look east towards the screen
        for i, y in enumerate(ys):
            place(k.table, f"GEO_Claude_Table_{n}{i + 1}", FUR, z, loc=(x, y, F))
            chairs += [(x - 0.50, y + d, 90) for d in (0.30, -0.30)]
    k.chairs("Claude", z, k.chrome, chairs)
    place(k.table, "GEO_Claude_Table_Teacher", FUR, z, loc=(6.80, -7.72, F), rot=90)
    k.chairs("Claude_Teacher", z, k.chrome, [(6.80, -8.16, 180)])
    place(k.board, "GEO_Claude_Whiteboard", FUR, z, loc=(x1 - 0.34, -4.55, F), rot=-90)
    place(k.tv, "GEO_Claude_TV", ELE, z, loc=(x1, -5.85, F + 1.85), rot=-90)
    place(k.ac, "GEO_Claude_AC", ELE, z, loc=(x1 - 0.205, -4.45, F + 2.62), rot=-90)
    for i, (a, l) in enumerate(((x0 + 0.62, 1.85), (x0 + 2.52, 1.90))):
        curtain(l, 2.92, 20 + i, "MAT_Curtain_Brown").obj(f"GEO_Claude_Curtain_{i + 1}", DEC, z, loc=(a, y0 + 0.24, F + 0.05))
    wire_basket(BLACK).obj("GEO_Claude_Basket", DEC, z, loc=(x0 + 0.34, y1 - 0.42, F))
    m = Mesh()
    e = Wall("y", x1, y1, "w")
    for s, h in ((2.7, 0.55), (3.45, 1.30)):
        outlet(m, e, s, h)
    m.obj("GEO_Claude_Outlets", ELE, z)


def apple(k):
    z, (x0, x1, y0, y1) = "rooms-south", APPLE
    chairs = []
    for i, x in enumerate((9.35, 10.40, 11.45, 12.42)):
        for n, y in (("N", -5.05), ("S", -7.05)):
            place(k.table, f"GEO_Apple_Table_{n}{i + 1}", FUR, z, loc=(x, y, F), rot=180)
            if i < 3:
                chairs += [(x + 0.50, y + d, -90) for d in (0.30, -0.30)]
    k.chairs("Apple", z, k.chrome, chairs)
    place(k.board, "GEO_Apple_Whiteboard", FUR, z, loc=(x0 + 0.36, -4.00, F), rot=90)
    place(k.tv, "GEO_Apple_TV", ELE, z, loc=(x0, -5.45, F + 1.85), rot=90)
    for i, (a, l) in enumerate(((x0 + 0.62, 2.10), (x0 + 2.80, 2.10))):
        curtain(l, 2.92, 30 + i, "MAT_Curtain_Brown").obj(f"GEO_Apple_Curtain_{i + 1}", DEC, z, loc=(a, y0 + 0.24, F + 0.05))
    m = Mesh()
    w = Wall("y", x0, y0, "e")
    for s, h in ((3.95, 1.95), (2.9, 0.55)):
        outlet(m, w, s, h)
    m.obj("GEO_Apple_Outlets", ELE, z)


def scratch(k):
    z, (x0, x1, y0, y1) = "rooms-east", SCRATCH
    yc = -1.30
    chairs = []
    for i in range(4):
        x = 14.20 + 1.20 * i
        for d, n in ((-0.302, "S"), (0.302, "N")):
            place(k.table, f"GEO_Scratch_Table_{n}{i + 1}", FUR, z, loc=(x, yc + d, F), rot=90 if d > 0 else -90)
            chairs += [(x + e, yc + math.copysign(0.80, d), 0 if d > 0 else 180) for e in (-0.30, 0.30)]
    k.chairs("Scratch", z, k.dark, chairs)
    place(k.table, "GEO_Scratch_Table_Teacher", FUR, z, loc=(x1 - 0.36, 0.68, F))
    k.chairs("Scratch_Teacher", z, k.dark, [(x1 - 1.02, 0.55, 90)])
    place(k.tv, "GEO_Scratch_TV", ELE, z, loc=(x1, -0.62, F + 1.90), rot=-90)
    place(k.ac, "GEO_Scratch_AC", ELE, z, loc=(x1 - 0.205, 0.85, F + 2.64), rot=-90)
    easel_board().obj("GEO_Scratch_Easel", FUR, z, loc=(x1 - 0.55, -1.95, F), rot=-62)
    kit_shelf().obj("GEO_Scratch_KitShelf", FUR, z, loc=(x0 + 0.26, -1.95, F), rot=90)
    m = Mesh()
    T = F + 0.75
    for i in range(3):
        tray(m, (17.35, -0.98, T + 0.05 * i), 0.44, 0.31, 0.05 if i < 2 else 0.08)
    bricks(m, (17.35, -0.98, T + 0.11), 0.17, 0.11, 70, 3)
    tray(m, (16.80, -1.02, T), 0.44, 0.31)
    bricks(m, (16.80, -1.02, T + 0.01), 0.17, 0.11, 60, 4)
    robot(m, (16.35, -1.12, T))
    robot(m, (16.10, -1.45, T), "MAT_Plastic_Yellow")
    m.obj("GEO_Scratch_RobotKits", FUR, z)
    for i, (x, y, a) in enumerate(((17.0, -1.42, 180), (15.0, -1.62, 0), (14.4, -1.0, 180))):
        place(k.laptop, f"GEO_Scratch_Laptop_{i + 1}", ELE, z, loc=(x, y, T), rot=a)
    m = Mesh()
    m.decal((X_COWORK + 0.27, y0 + 0.263, F + 1.35), (-1, 0, 0), 0.20, 0.28, "MAT_Brand_White")  # sheet of paper on the pilaster
    n = Wall("x", y1, x0, "s")
    outlet(m, n, 3.2, 1.05)
    outlet(m, Wall("y", x1, y1, "w"), 2.75, 0.62)
    m.obj("GEO_Scratch_Outlets", ELE, z)


def microsoft(k):
    z, (x0, x1, y0, y1) = "rooms-east", MICROSOFT
    yc = 3.70
    chairs = []
    for i in range(4):
        x = 13.58 + 1.205 * i
        for d, n in ((-0.302, "S"), (0.302, "N")):
            place(k.table, f"GEO_Microsoft_Table_{n}{i + 1}", FUR, z, loc=(x, yc + d, F), rot=90 if d > 0 else -90)
            chairs += [(x + e, yc + math.copysign(0.79, d), 0 if d > 0 else 180) for e in (-0.30, 0.30)]
    k.chairs("Microsoft", z, k.dark, chairs)
    place(k.table, "GEO_Microsoft_Table_End", FUR, z, loc=(18.12, yc, F))
    place(k.yellow, "GEO_Microsoft_Chair_Yellow", FUR, z, loc=(18.75, 4.68, F), rot=-20)
    m = Mesh()  # low white cabinet in the corner
    m.box((x1 - 0.40, y1 - 0.92, F), (x1, y1 - 0.02, F + 0.76), WHITE)
    m.box((x1 - 0.404, y1 - 0.475, F + 0.03), (x1 - 0.40, y1 - 0.469, F + 0.74), "MAT_Laptop_Grey")
    m.obj("GEO_Microsoft_Cabinet", FUR, z)
    place(k.bracket, "GEO_Microsoft_TVBracket", ELE, z, loc=(x1, 3.75, F + 1.78), rot=-90)
    place(k.ac, "GEO_Microsoft_AC", ELE, z, loc=(x1 - 0.205, 2.20, F + 2.62), rot=-90)
    place(k.laptop, "GEO_Microsoft_Laptop", ELE, z, loc=(18.05, 3.95, F + 0.75), rot=75)
    m = Mesh()
    outlet(m, Wall("y", x1, y1, "w"), 1.0, 2.25)
    outlet(m, Wall("y", x1, y1, "w"), 3.3, 0.62)
    m.obj("GEO_Microsoft_Outlets", ELE, z)


def google(k):
    z, (x0, x1, y0, y1) = "rooms-north", GOOGLE
    chairs = []
    for i in range(4):  # rows look north towards the screen
        y = 1.05 + 0.98 * i
        for x, n in ((5.36, "W"), (7.62, "E")):
            place(k.table, f"GEO_Google_Table_{n}{i + 1}", FUR, z, loc=(x, y, F), rot=90)
            chairs += [(x + e, y - 0.48, 180) for e in (-0.30, 0.30)]
    k.chairs("Google", z, k.grey, chairs)
    place(k.tv, "GEO_Google_TV", ELE, z, loc=(x0 + 0.86, y1, F + 1.85))
    place(k.ac, "GEO_Google_AC", ELE, z, loc=(x0 + 2.14, y1 - 0.205, F + 2.38))
    place(k.board, "GEO_Google_Whiteboard", FUR, z, loc=(x0 + 3.10, y1 - 0.42, F), rot=-14)
    m = Mesh()
    w = Wall("x", y1, x0, "s")
    outlet(m, w, 0.12, 0.62)
    w.box(m, (1.53, 1.63), (-0.04, 0), (1.42, 1.52), "MAT_Boiler_Red")  # fire call point
    w.box(m, (1.56, 1.60), (-0.042, -0.04), (1.45, 1.49), "MAT_Brand_White")
    m.obj("GEO_Google_WallDevices", ELE, z)


def meta(k):
    z, (x0, x1, y0, y1) = "rooms-north", META
    T = F + 0.75
    place(k.long, "GEO_Meta_Table_1", FUR, z, loc=(x0 + 0.36, 10.35, F), rot=180)
    place(k.long, "GEO_Meta_Table_2", FUR, z, loc=(x0 + 0.70, 8.95, F), rot=90)
    place(k.long, "GEO_Meta_Table_3", FUR, z, loc=(9.72, y1 - 0.34, F), rot=90)
    place(k.long, "GEO_Meta_Table_4", FUR, z, loc=(x1 - 0.36, 10.10, F))
    place(k.yellow, "GEO_Meta_Chair_Yellow", FUR, z, loc=(x0 + 0.98, 10.45, F), rot=-72)
    k.chairs("Meta", z, k.chrome, [(9.45, y1 - 0.98, 170), (x0 + 0.55, 8.35, 190), (x1 - 0.98, 9.75, 80)])
    oak_shelf().obj("GEO_Meta_Shelf", FUR, z, loc=(x1 - 0.52, y1 - 0.20, F))
    place(k.bracket, "GEO_Meta_TVBracket", ELE, z, loc=(10.15, y1, F + 1.72))
    cable_heap(4).obj("GEO_Meta_Cables", ELE, z, loc=(x1 - 0.36, 10.15, T))
    m = Mesh()  # closed laptop and headphones on the table under the bracket
    m.box((9.28, y1 - 0.46, T), (9.61, y1 - 0.23, T + 0.02), "MAT_Laptop_Grey")
    m.tube([(9.95 + 0.085 * math.cos(math.pi * i / 8), y1 - 0.33, T + 0.05 + 0.09 * math.sin(math.pi * i / 8)) for i in range(9)], 0.011, BLACK, 8)
    for x in (9.865, 10.035):
        m.cyl((x - 0.018, y1 - 0.33, T + 0.045), (x + 0.018, y1 - 0.33, T + 0.045), 0.042, BLACK, 16)
    outlet(m, Wall("x", y1, x0, "s"), 2.95, 2.18)
    outlet(m, Wall("y", x0, y0, "e"), 4.7, 0.95)
    m.obj("GEO_Meta_SmallParts", ELE, z)
    # field for robot football, leaning against the west wall
    m = Mesh()
    a, b = 6.95, 8.15
    p = lambda s, t, d=0.0: (x0 + 0.30 * (1 - t) + 0.03 + d, a + (b - a) * s, F + 0.02 + 1.12 * t)
    m.face([p(0, 0), p(1, 0), p(1, 1), p(0, 1)], "MAT_Field_Green")
    m.face([p(0, 1, -0.02), p(1, 1, -0.02), p(1, 0, -0.02), p(0, 0, -0.02)], WHITE)
    for s0, s1, t0, t1 in ((0.49, 0.51, 0.04, 0.96), (0.03, 0.97, 0.03, 0.05), (0.03, 0.97, 0.95, 0.97), (0.03, 0.045, 0.03, 0.97), (0.955, 0.97, 0.03, 0.97), (0.03, 0.20, 0.30, 0.32), (0.03, 0.20, 0.68, 0.70), (0.19, 0.205, 0.30, 0.70), (0.80, 0.97, 0.30, 0.32), (0.80, 0.97, 0.68, 0.70), (0.795, 0.81, 0.30, 0.70)):
        m.face([p(s0, t0, 0.003), p(s1, t0, 0.003), p(s1, t1, 0.003), p(s0, t1, 0.003)], "MAT_Brand_White", uvs=[(0, 0)] * 4)
    m.obj("GEO_Meta_RobotField", FUR, z)
    leafy_plant(0.62, 40, 5, 0.12, 0.22).obj("GEO_Meta_Plant", DEC, z, loc=(x0 + 0.92, y0 + 0.42, F))


def director(k):
    z, (x0, x1, y0, y1) = "rooms-north", DIRECTOR
    T = F + 0.75
    xc = 17.60
    place(k.long, "GEO_Director_Desk", FUR, z, loc=(xc - 0.1, 10.58, F), rot=90)
    office_chair().obj("GEO_Director_Chair", FUR, z, loc=(xc - 0.25, 11.25, F), rot=4)
    for i, d in enumerate((-0.302, 0.302)):
        place(k.long, f"GEO_Director_Table_{i + 1}", FUR, z, loc=(xc + d, 9.61, F), rot=0 if d > 0 else 180)
    k.chairs("Director", z, k.dark, [(xc - 0.80, 9.88, 90), (xc - 0.80, 9.28, 90), (xc + 0.80, 9.88, -90), (xc + 0.80, 9.28, -90)])
    k.chairs("Director_Wall", z, k.dark, [(x1 - 0.42, 9.35, -78)])
    place(k.ac, "GEO_Director_AC", ELE, z, loc=(x1 - 0.205, 11.35, F + 2.62), rot=-90)
    m = Mesh()
    m.box((xc - 0.40, 10.42, T), (xc + 0.20, 10.80, T + 0.004), "MAT_Chair_BlackLeather")
    m.box((xc - 0.70, 10.45, T), (xc - 0.46, 10.75, T + 0.07), "MAT_Wood_DarkFrame")
    m.box((xc - 0.69, 10.46, T + 0.07), (xc - 0.47, 10.74, T + 0.085), "MAT_Brand_White")
    for x, y in ((xc - 0.02, 10.08), (xc + 0.09, 10.06)):
        m.box((x - 0.045, y - 0.045, T), (x + 0.045, y + 0.045, T + 0.045), "MAT_Brass")
    m.obj("GEO_Director_DeskParts", FUR, z)
    m = Mesh()
    outlet(m, Wall("x", y1, x0, "s"), 1.0, 1.95)
    outlet(m, Wall("x", y1, x0, "s"), 2.2, 0.66)
    m.obj("GEO_Director_Outlets", ELE, z)


# ------------------------------------------------------------------ hall
def hall(k):
    z = "hall"
    # values wall: posters, banners, moss and three benches (v01/19-31, v10/28-47)
    w = Wall("y", X_HALL_W, 0.0, "e")
    m = Mesh()
    for i in range(7):
        c = 4.32 - 0.66 * (6 - i)
        m.decal(w.p(c - 0.25, -0.030, 1.10), w.right(), 0.50, 0.98, "MAT_Values_Posters", u=(i / 7, (i + 1) / 7))
        w.box(m, (c - 0.20, c + 0.20), (-0.028, -0.018), (1.16, 1.86), "MAT_Laptop_Grey")
    m.decal(w.p(2.34 - 2.20, -0.022, 2.20), w.right(), 4.40, 0.72, "MAT_Values_Banners")
    m.obj("GEO_Hall_Values", "COL_Branding", z)
    for i, y in enumerate((-0.18, 4.86)):
        moss_tuft(f"Hall_Values_{i + 1}", X_HALL_W + 0.02, y, 2.30, 1, 0, z, 0.40, 0.44)
    b = bench().data("ME_Bench")
    for i, y in enumerate((4.38, 2.55, 0.72)):
        place(b, f"GEO_Hall_Bench_{i + 1}", FUR, z, loc=(X_HALL_W + 0.03 + 0.27, y, F), rot=90)
    black_cooler().obj("GEO_Hall_WaterCooler", FUR, z, loc=(X_HALL_W + 0.24, -0.40, F), rot=90)
    # recess
    m = Mesh()
    m.box((X_RECESS + 0.018, 5.62, F + 1.15), (X_RECESS + 0.06, 6.12, F + 1.46), BLACK)
    m.box((X_RECESS + 0.06, 5.635, F + 1.165), (X_RECESS + 0.0615, 6.105, F + 1.445), "MAT_Screen_Off")
    m.obj("GEO_Recess_Monitor", ELE, z)
    column_ac().obj("GEO_Recess_AirConditioner", ELE, z, loc=(X_RECESS + 0.42, 6.04, F), rot=60)
    # lobby: shallow cabinet, extinguisher and bin (v08/0-8, v03/6)
    m = Mesh()
    x, y0, y1 = X_LOBBY, -3.34, -2.36
    m.box((x + 0.001, y0, F + 0.03), (x + 0.24, y1, F + 0.80), WHITE)
    m.box((x, y0 - 0.012, F + 0.80), (x + 0.012, y1 + 0.012, F + 0.83), BLACK)
    for y in (y0 + (y1 - y0) / 2,):
        m.box((x + 0.24, y - 0.002, F + 0.05), (x + 0.2405, y + 0.002, F + 0.78), "MAT_Laptop_Grey")
    m.obj("GEO_Lobby_Cabinet", FUR, z)
    extinguisher().obj("GEO_Lobby_Extinguisher", DEC, z, loc=(X_LOBBY + 0.14, -3.52, F), rot=90)
    wire_basket().obj("GEO_Lobby_Bin", DEC, z, loc=(X_LOBBY + 0.20, -2.15, F))
    wire_basket().obj("GEO_Passage_Basket", DEC, z, loc=(X_APPLE_E + 0.20, Y_PASSAGE[0] + 0.20, F))
    m = Mesh()  # fire safety poster on the Apple glass (v05/64); the pictures are not reproduced
    e = Wall("y", X_APPLE_E, Y_PASSAGE[0], "e")
    e.box(m, (0.26, 1.06), (0.078, 0.092), (1.34, 1.90), "MAT_Brand_White")
    for i in range(4):
        for j in range(2):
            e.box(m, (0.31 + i * 0.18, 0.46 + i * 0.18), (0.0765, 0.078), (1.42 + j * 0.21, 1.58 + j * 0.21), ("MAT_Laptop_Grey", "MAT_Cardboard", "MAT_Blind_Teal")[(i + 2 * j) % 3])
    m.obj("GEO_Passage_FirePoster", DEC, z)
    m = Mesh()
    for x, y in ((12.0, 0.4), (3.2, -1.2), (9.2, 5.9)):
        m.lathe((x, y, F + 3.18), [(0, 0), (0.045, 0.02), (0.055, 0.07), (0.055, 0.20), (0.075, 0.21), (0.075, 0.27), (0, 0.27)], WHITE, 16)
        m.lathe((x, y, F + 3.172), [(0, 0), (0.026, 0.008), (0.03, 0.03), (0, 0.03)], "MAT_Screen_Off", 12)
    m.obj("GEO_Hall_Cameras", ELE, z)
    m = Mesh()
    for x, y in ((2.0, -3.4), (5.2, -1.5), (10.6, 2.6), (16.0, 5.75)):
        m.lathe((x, y, F + CEIL_H - 0.05), [(0, 0), (0.045, 0), (0.052, 0.03), (0.052, 0.05), (0, 0.05)], WHITE, 16)
    m.obj("GEO_Hall_SmokeDetectors", ELE, z)


def filmed_rooms():
    k = Kit()
    for room in (claude, apple, scratch, microsoft, google, meta, director, hall):
        room(k)
