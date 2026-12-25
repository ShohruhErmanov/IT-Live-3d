"""Renders the academy signage seen in the photos to textures (orthographic, emission only).

Usage: blender -b --factory-startup --python-exit-code 2 --python make_branding.py -- <output-dir>
Text sizes and layout follow photos 02, 04, 05, 06, 09, 12 and 16 and the videos of 25 December 2026. No phone numbers are reproduced.
"""
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from itla_lib import logo  # noqa: E402

OUT = sys.argv[sys.argv.index("--") + 1]
os.makedirs(OUT, exist_ok=True)
SC = bpy.context.scene
FONTS = "C:/Windows/Fonts/"
RED, WHITE, DARK = "c4161c", "f7f3f3", "241a1c"


def lin(h):
    return [((v / 255 + 0.055) / 1.055) ** 2.4 if v > 10 else v / 255 / 12.92 for v in bytes.fromhex(h)] + [1]


def mat(h):
    m = bpy.data.materials.get(h) or bpy.data.materials.new(h)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    e, o = nt.nodes.new("ShaderNodeEmission"), nt.nodes.new("ShaderNodeOutputMaterial")
    e.inputs[0].default_value = lin(h)
    nt.links.new(e.outputs[0], o.inputs[0])
    return m


def poly(pieces, color, x=0, y=0, s=1, z=0.1, rot=False):
    v, f = [], []
    for p in pieces:
        f.append(range(len(v), len(v) + len(p)))
        v += [((-b * s + x) if rot else a * s + x, (a * s + y) if rot else b * s + y, z) for a, b in p]
    me = bpy.data.meshes.new("p")
    me.from_pydata(v, [], [list(k) for k in f])
    me.materials.append(mat(color))
    SC.collection.objects.link(bpy.data.objects.new("p", me))


def rrect(x0, y0, x1, y1, r):
    import math

    pts = []
    for cx, cy, a in ((x1 - r, y0 + r, -90), (x1 - r, y1 - r, 0), (x0 + r, y1 - r, 90), (x0 + r, y0 + r, 180)):
        pts += [(cx + r * math.cos(math.radians(a + 15 * i)), cy + r * math.sin(math.radians(a + 15 * i))) for i in range(7)]
    return pts


def text(body, x, y, size, color, font="arialbd.ttf", align="CENTER", z=0.2, width=None):
    cu = bpy.data.curves.new("t", "FONT")
    cu.body, cu.size, cu.align_x = body, size, align
    if os.path.exists(FONTS + font):
        cu.font = bpy.data.fonts.load(FONTS + font, check_existing=True)
    ob = bpy.data.objects.new("t", cu)
    ob.location = (x, y, z)
    cu.materials.append(mat(color))
    SC.collection.objects.link(ob)
    if width:
        bpy.context.view_layer.update()
        ob.scale.x = width / ob.dimensions.x


def word(x, y, s, it=WHITE, live=DARK, dot=WHITE, w=0.135, rot=False):
    k = logo.wordmark(w)
    for part, col in (("it", it), ("live", live), ("dot", dot)):
        poly(k[part], col, x, y, s, rot=rot)


def shoot(name, w, h, px, alpha=False):
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = max(w, h)
    cam.location = (w / 2, h / 2, 5)
    SC.collection.objects.link(cam)
    SC.camera = cam
    r = SC.render
    r.engine = "CYCLES"
    SC.cycles.device, SC.cycles.samples, SC.cycles.use_denoising = "CPU", 24, False
    r.resolution_x, r.resolution_y, r.resolution_percentage = round(w * px), round(h * px), 100
    r.film_transparent = alpha
    SC.view_settings.view_transform = "Standard"
    r.image_settings.file_format = "PNG"
    r.image_settings.color_mode = "RGBA" if alpha else "RGB"
    r.filepath = os.path.join(OUT, name + ".png")
    bpy.ops.render.render(write_still=True)
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob)
    print("branding", name)


bpy.ops.wm.read_factory_settings(use_empty=True)
SC = bpy.context.scene
SC.world = bpy.data.worlds.new("w")

# red band, one repeat = 0.54 x 0.19 m
S = 0.0918
poly([logo.rect(-1, -1, 2, 2)], RED, z=0)
word(0.10, 0.079, S)
text("ACADEMY", 0.10 + 1.80 * S, 0.0215, 0.0640, WHITE, width=3.0 * S)
shoot("T_LogoBand_BaseColor", 0.54, 0.19, 950)


def room_sign(name, lines, icon=None, letter=None):
    """0.36 x 0.12 m door plate: red shadow card, white card, vertical wordmark, icon, name."""
    poly([rrect(0.085, 0.004, 0.352, 0.116, 0.024)], "8f1420", z=0.0)
    poly([rrect(0.004, 0.012, 0.340, 0.104, 0.022)], "fbf6f8", z=0.05)
    word(0.036, 0.024, 0.0185, it=RED, live=DARK, dot=RED, rot=True)
    poly([logo.rect(0.049, 0.022, 0.0505, 0.094)], "7a5560")
    if letter:
        text(letter, 0.097, 0.030, 0.082, "17120f", "georgiab.ttf")
    for p in icon or []:
        poly([p], "17120f")
    size = 0.046 if len(lines) == 2 else 0.050
    ys = (0.063, 0.029) if len(lines) == 2 else (0.043,)
    for t, y in zip(lines, ys):
        text(t, 0.232, y, size, "b01e30")
    shoot(name, 0.36, 0.12, 1420, alpha=True)


people = []
for cx, s in ((0.076, 0.8), (0.118, 0.8), (0.097, 1.05)):
    people += [logo.circle(cx, 0.070 + 0.006 * (s > 1), 0.0095 * s), rrect(cx - 0.012 * s, 0.036, cx + 0.012 * s, 0.036 + 0.022 * s, 0.005)]
burst = []
import math  # noqa: E402

for i in range(12):
    a = math.pi * i / 6
    d, n = (math.cos(a), math.sin(a)), (-math.sin(a) * 0.0028, math.cos(a) * 0.0028)
    burst.append([(0.097 + n[0], 0.058 + n[1]), (0.097 - n[0], 0.058 - n[1]), (0.097 + d[0] * 0.027 - n[0], 0.058 + d[1] * 0.027 - n[1]), (0.097 + d[0] * 0.027 + n[0], 0.058 + d[1] * 0.027 + n[1])])
cloche = [[(0.097 + 0.026 * math.cos(t * math.pi / 12), 0.046 + 0.026 * math.sin(t * math.pi / 12)) for t in range(13)], logo.rect(0.066, 0.039, 0.128, 0.043), logo.circle(0.097, 0.075, 0.004)]
bell = [logo.rect(0.070, 0.040, 0.124, 0.047), [(0.097 + 0.021 * math.cos(t * math.pi / 12), 0.050 + 0.021 * math.sin(t * math.pi / 12)) for t in range(13)]]
room_sign("T_Sign_HR", ["HR", "room"], people)
room_sign("T_Sign_Claude", ["Claude", "room"], burst)
room_sign("T_Sign_Scratch", ["Scratch", "room"], letter="S")
room_sign("T_Sign_Kitchen", ["Kitchen"], cloche)
room_sign("T_Sign_Reception", ["RECEPTION"], bell)


def ring(cx, cy, rx, ry, w, n=24, a0=0.0, a1=360.0):
    """Elliptic band as quads."""
    p = lambda a, k: (cx + (rx + k) * math.cos(a), cy + (ry + k) * math.sin(a))
    t = [math.radians(a0 + (a1 - a0) * i / n) for i in range(n + 1)]
    return [[p(u, -w / 2), p(v, -w / 2), p(v, w / 2), p(u, w / 2)] for u, v in zip(t, t[1:])]


# further rooms, videos v01, v03, v04, v06, v10; the pictograms are simplified
apple = [logo.circle(0.089, 0.054, 0.0175), logo.circle(0.104, 0.054, 0.0175), rrect(0.082, 0.040, 0.111, 0.066, 0.006), [(0.098, 0.075), (0.104, 0.079), (0.108, 0.088), (0.101, 0.085)]]
squares = [logo.rect(x, y, x + 0.022, y + 0.022) for x in (0.073, 0.098) for y in (0.034, 0.059)]
knot = [q for i in range(6) for q in ring(0.097 + 0.0115 * math.cos(math.pi * i / 3), 0.058 + 0.0115 * math.sin(math.pi * i / 3), 0.0125, 0.0125, 0.0035, 14)]
loop = ring(0.0845, 0.058, 0.0125, 0.016, 0.006) + ring(0.1095, 0.058, 0.0125, 0.016, 0.006)
person = [logo.circle(0.097, 0.076, 0.0125), rrect(0.075, 0.030, 0.119, 0.060, 0.010)]
room_sign("T_Sign_Apple", ["Apple", "room"], apple)
room_sign("T_Sign_Microsoft", ["Microsoft", "room"], squares)
room_sign("T_Sign_Google", ["Google", "room"], ring(0.097, 0.058, 0.021, 0.021, 0.009, 24, 45, 360) + [logo.rect(0.097, 0.0535, 0.1225, 0.0625)])
room_sign("T_Sign_OpenAI", ["OpenAI", "room"], knot)
room_sign("T_Sign_Meta", ["Meta", "room"], loop)
room_sign("T_Sign_Director", ["Director"], person)

# exit arrow plate beside the kitchen door, 0.19 x 0.10 m (v03/6)
poly([logo.rect(-1, -1, 1, 1)], "b3151f", z=0)
text("CHIQISH", 0.095, 0.066, 0.031, WHITE)
poly([logo.rect(0.06, 0.022, 0.155, 0.040), [(0.030, 0.031), (0.066, 0.006), (0.066, 0.056)]], WHITE)
shoot("T_Sign_ExitArrow", 0.19, 0.10, 1200)

# seven posters of the values wall (v10/28-47, v01/20): titles as filmed; the small text cannot be read and stays grey lines
VALUES = (["MOSLASHUV-", "CHANLIK"], ["MAS\u2019ULIYATLILIK"], ["JAMOAVIYLIK"], ["ADOLATLILIK"], ["TARTIBLILIK"], ["MIJOZ E\u2019TIBORIMIZ", "MARKAZIDA"], ["YANGILIKLARGA", "OCHIQLIK"])
PW, PH = 0.50, 0.98
for k, lines in enumerate(VALUES):
    x = k * PW
    house = lambda i: [(x + i, i), (x + PW - i, i), (x + PW - i, PH - 0.17 - i * 0.3), (x + PW / 2, PH - i * 1.2), (x + i, PH - 0.17 - i * 0.3)]
    poly([house(0.012)], "c9c5c7", z=0.0)
    poly([house(0.018)], "fbf9fa", z=0.02)
    for a_, b_ in (((0.03, 0.80), (0.25, 0.70)), ((0.25, 0.70), (0.47, 0.80))):  # folded flap line
        poly([[(x + a_[0], a_[1]), (x + b_[0], b_[1]), (x + b_[0], b_[1] + 0.005), (x + a_[0], a_[1] + 0.005)]], "a32035", z=0.04)
    poly(ring(x + 0.25, 0.845, 0.034, 0.034, 0.010), "a32035", z=0.05)
    poly([logo.circle(x + 0.25, 0.845, 0.014)], "33475e", z=0.05)
    for j, t in enumerate(lines):
        text(t, x + 0.25, (0.655, 0.618)[j] if len(lines) == 2 else 0.635, 0.036, "3b1620", width=min(0.40, 0.027 * len(t)))
    for j in range(4):
        poly([logo.rect(x + 0.07 + 0.012 * j, 0.575 - 0.020 * j, x + 0.43 - 0.012 * j, 0.581 - 0.020 * j)], "8f898d", z=0.05)
    for c, col in ((0.145, "2f9a4c"), (0.355, "c4263a")):
        poly([logo.circle(x + c, 0.455, 0.017)], col, z=0.05)
        for g in range(5):
            for j in range(3):
                y = 0.415 - 0.077 * g - 0.015 * j
                poly([logo.rect(x + c - 0.075, y, x + c + (0.075, 0.066, 0.040)[j], y + 0.005)], "9c969a", z=0.05)
shoot("T_Values_Posters", PW * 7, PH, 580, alpha=True)

# the two banners above them, 4.40 x 0.72 m together
BW = 4.40
poly([logo.rect(0.0, 0.27, BW, 0.72), logo.rect(0.35, 0.0, BW - 0.35, 0.23)], "8f1a2c", z=0)
poly([logo.rect(0.012, 0.282, BW - 0.012, 0.708), logo.rect(0.362, 0.012, BW - 0.362, 0.218)], "f6f3f4", z=0.05)
text("iT VA ZAMONAVIY KASBLARNI SIFATLI O\u2018RGATISH ORQALI, XALQARO DARAJADAGI", BW / 2, 0.525, 0.12, "3a1a22", width=4.15)
text("RAQOBATDOSH MUTAXASSISLARNI TAYYORLASH.", BW / 2, 0.345, 0.12, "3a1a22", width=2.75)
text("BIZNI USHBU QADRIYATLAR BIRLASHTIRADI!", BW / 2, 0.070, 0.115, "3a1a22", width=3.35)
shoot("T_Values_Banners", BW, 0.72, 465, alpha=True)

# entrance banner, 1.66 x 0.90 m
poly([logo.rect(-1, -1, 3, 3)], "d01424", z=0)
word(0.30, 0.56, 0.305, live="8d1a26")
text("ACADEMY", 0.83, 0.285, 0.34, WHITE, width=1.18)
text("KIRISH", 0.83, 0.045, 0.34, WHITE, width=0.80)
shoot("T_EntranceBanner_BaseColor", 1.66, 0.90, 620)

# opening hours plate as photographed, 0.42 x 0.50 m
poly([rrect(0.005, 0.005, 0.415, 0.495, 0.03)], "aeb4b6", z=0)
word(0.145, 0.425, 0.036, it="f4f6f6", live="f4f6f6", dot="f4f6f6")
for y in (0.40, 0.135):
    poly([logo.rect(0.03, y, 0.39, y + 0.004)], "f4f6f6")
text("ISH VAQTI:", 0.21, 0.315, 0.062, "f8fafa")
text("Dushanba - Shanba", 0.21, 0.260, 0.030, "f8fafa", "arial.ttf")
text("08:00 - 20:00", 0.21, 0.170, 0.056, "f8fafa")
shoot("T_HoursPlate", 0.42, 0.50, 1000, alpha=True)

# chevron safety band, one repeat 0.083 x 0.20 m
poly([logo.rect(-1, -1, 1, 1)], "cf1626", z=0)
poly([logo.rect(-1, 0.018, 1, 0.027), logo.rect(-1, 0.173, 1, 0.182)], WHITE)
poly([[(0.022, 0.055), (0.036, 0.055), (0.062, 0.100), (0.048, 0.100)], [(0.048, 0.100), (0.062, 0.100), (0.036, 0.145), (0.022, 0.145)]], WHITE)
shoot("T_ChevronBand_BaseColor", 0.083, 0.20, 1200)

# WC doors, 0.80 x 1.70 m; silhouettes traced from photo 15 (x, y in units of the figure, y up)
def curve(pts, k=5):
    """Closed Catmull-Rom outline."""
    out, n = [], len(pts)
    for i in range(n):
        p = [pts[(i + j - 1) % n] for j in range(4)]
        for s in range(k):
            t = s / k
            out.append(tuple(0.5 * (2 * p[1][a] + (p[2][a] - p[0][a]) * t + (2 * p[0][a] - 5 * p[1][a] + 4 * p[2][a] - p[3][a]) * t * t + (3 * p[1][a] - p[0][a] - 3 * p[2][a] + p[3][a]) * t**3) for a in (0, 1)))
    return out


WOMAN = [
    curve([(0.00, 0.66), (0.10, 0.70), (0.30, 0.74), (0.62, 0.86), (0.90, 0.95), (1.00, 0.93), (0.92, 0.86), (0.66, 0.78), (0.36, 0.68), (0.12, 0.63)]),  # brim
    curve([(0.27, 0.76), (0.29, 0.90), (0.38, 0.99), (0.55, 1.00), (0.70, 0.98), (0.74, 0.90), (0.62, 0.86), (0.44, 0.80)]),  # crown
    curve([(0.28, 0.67), (0.30, 0.58), (0.38, 0.52), (0.40, 0.44), (0.58, 0.44), (0.62, 0.52), (0.72, 0.53), (0.74, 0.60), (0.79, 0.66), (0.77, 0.72), (0.78, 0.80), (0.60, 0.77), (0.42, 0.70)]),  # face, neck
    curve([(0.05, 0.38), (0.20, 0.43), (0.40, 0.47), (0.60, 0.46), (0.76, 0.42), (0.82, 0.30), (0.80, 0.12), (0.74, 0.02), (0.55, 0.00), (0.32, 0.06), (0.16, 0.20)]),  # shoulders
]
WOMAN_CUT = [[(0.17, 0.44), (0.24, 0.45), (0.50, 0.25), (0.76, 0.01), (0.70, -0.02), (0.44, 0.20)]]
MAN = [
    [(0.18, 0.80), (0.14, 0.98), (0.66, 1.02), (0.68, 0.84)],  # top hat
    curve([(0.00, 0.72), (0.04, 0.78), (0.20, 0.79), (0.68, 0.83), (0.88, 0.83), (0.86, 0.79), (0.66, 0.77), (0.24, 0.73)]),
    curve([(0.16, 0.74), (0.15, 0.66), (0.10, 0.62), (0.16, 0.57), (0.18, 0.50), (0.32, 0.47), (0.44, 0.44), (0.66, 0.50), (0.72, 0.62), (0.72, 0.76), (0.44, 0.75)]),
    [(0.12, 0.40), (0.30, 0.42), (0.10, 0.12), (0.06, 0.26)],  # left lapel
    [(0.12, 0.00), (0.40, 0.40), (0.68, 0.47), (1.00, 0.36), (0.82, 0.24), (0.50, 0.20), (0.34, 0.14)],
]
for sfx, x, y, s, figure, cut in (("A", 0.17, 0.72, 0.50, WOMAN, WOMAN_CUT), ("E", 0.24, 0.70, 0.52, [[(px * 0.66, py) for px, py in piece] for piece in MAN], [])):
    poly([logo.rect(-1, -1, 3, 3)], "17906c", z=0)
    text("WC", 0.42, 1.40, 0.32, WHITE)
    poly(figure, WHITE, x, y, s)
    if cut:
        poly(cut, "17906c", x, y, s, z=0.15)
    shoot("T_WCDoor_" + sfx, 0.80, 1.70, 480)

# pylon panel, 0.62 x 1.55 m (phone numbers deliberately omitted)
poly([logo.rect(-1, -1, 3, 3)], "1d1f23", z=0)
word(0.045, 1.10, 0.146, it=RED, live=WHITE, dot=RED, w=0.17)
poly([rrect(0.05, 0.52, 0.57, 0.90, 0.03)], "c4161c", z=0.05)
text("iT va zamonaviy", 0.31, 0.745, 0.078, WHITE, width=0.45)
text("kasblar markazi", 0.31, 0.615, 0.078, WHITE, width=0.45)
shoot("T_Pylon_BaseColor", 0.62, 1.55, 640)
