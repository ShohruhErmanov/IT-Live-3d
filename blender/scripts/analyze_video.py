"""Single-view metrology on key frames of the ten videos of 25 December 2026 (720 x 1280 px, hand-held phone).

Usage (no Blender UI needed, numpy only): <blender>/4.5/python/bin/python analyze_video.py

Same method and same assumption as analyze_references.py: corners of the 0.60 m floor tiles were picked by hand, a camera is fitted
to every frame and points on the floor are read off in metres. One focal length is shared by all frames, because all of them come
from the same phone. ANCHOR ties a frame to the plan (itla_lib/plan.py): direction in which the frame looks, and one point of it with
known plan coordinates. The printed cameras are the `v..` entries of setup_cameras.MATCHED.
The frames themselves stay outside the repository (blender/references is ignored by git, people can be seen).
"""
import numpy as np

import analyze_references as a

a.W, a.H = 720, 1280
# corridor and hall: picks were made on enlarged pictures, c() converts them back to video pixels
c = lambda x, y, right=0: ((x - 1008 * right) / 1.4, 440 + y / 1.4)
P = lambda right, d: {k: c(x, y, right) for k, (x, y) in d.items()}
# frame: (tile corners (i, j) -> pixel, named points on the floor)
FRAMES = {
"v08_000.5":(P(0,{(1,0):(322,854),(1,1):(377,546),(1,2):(406,368),(1,3):(427,253),(1,4):(441,172),(2,0):(816,900),(2,1):(737,580),(2,2):(690,396),(2,3):(657,275),(2,4):(639,192),(0,1):(25,513),(0,2):(143,342),(0,3):(213,232)}),
  P(0,{"openai base W":(300,28),"openai base E":(850,95),"claude NW corner":(788,238),"claude W base S":(1000,660),"cabinet S":(125,355),"cabinet N":(232,185)})),
"v08_018":(P(1,{(0,0):(1195,1085),(0,1):(1187,912),(0,2):(1182,783),(0,3):(1179,697),(0,4):(1176,632),(1,0):(1525,1043),(1,1):(1452,878)}),
  P(1,{"pillar NW":(1395,790),"pillar/door edge":(1517,783),"claude skirt E end":(1600,965),"apple base NE":(1330,490),"scratch base":(1330,460),"scratch base W":(1010,462)})),
"v10_061":(P(1,{(1,0):(1292,985),(1,1):(1355,770),(1,2):(1385,635),(1,3):(1415,545),(1,4):(1438,484),(0,1):(1058,760),(0,2):(1150,628),(0,3):(1216,540),(0,4):(1262,475),(2,0):(1672,1000)}),
  P(1,{"claude skirt E end":(1060,430),"claude NW":(1285,283),"kitchen wall":(1365,240),"kitchen door N":(1475,242),"pillar N face":(1050,520),"values wall S end":(1455,810)})),
"v10_066":(P(0,{(0,1):(137,598),(0,2):(235,450),(0,3):(305,345),(0,4):(350,270),(1,0):(392,892),(1,1):(452,631),(1,2):(491,472),(1,3):(513,362),(1,4):(530,293),(2,0):(833,948),(2,1):(781,667),(2,2):(751,493),(2,3):(730,385),(2,4):(716,305)}),
  P(0,{"microsoft NW corner":(827,176),"microsoft W base":(1000,480),"meta door W":(470,98),"meta door E":(620,105),"pillar E":(690,112),"door8 E":(850,120),"bench N foot":(172,115)})),
"v01_022":(P(1,{(0,0):(1035,860),(0,1):(1200,645),(0,2):(1310,518),(0,3):(1385,428),(0,4):(1440,363),(1,0):(1412,910),(1,1):(1498,677),(1,2):(1548,538),(1,3):(1585,440),(1,4):(1608,372),(2,0):(1827,967),(2,1):(1811,713),(2,2):(1803,562),(2,3):(1797,460),(2,4):(1792,388)}),
  P(1,{"meta door W":(1690,185),"meta door E":(1830,190),"pillar E":(1890,192),"bench feet 1":(1080,490),"bench feet 2":(1322,300),"bench N foot":(1440,210)})),
"v01_003":(P(0,{(0,0):(348,1080),(0,1):(463,783),(0,2):(527,608),(1,0):(828,1172),(1,1):(818,835),(1,2):(805,640),(-1,1):(155,743),(-1,2):(285,583)}),
  P(0,{"scratch SW corner":(338,508),"scratch W base":(5,915),"far glass W":(720,395),"far glass E":(300,370),"apple NE corner":(800,592)})),
"v05_071":(P(0,{(0,0):(583,1135),(0,1):(562,887),(0,2):(553,738),(1,2):(803,747),(1,1):(880,893)}),
  P(0,{"apple side S":(352,632),"apple NE corner":(773,648),"far glass near":(225,1050),"far glass 2":(300,820)})),
"v10_050":(P(0,{(0,0):(563,905),(0,1):(722,738),(0,2):(835,620),(0,3):(910,540),(1,0):(930,1085)}),
  P(0,{"ms glass end":(425,690),"ms wall":(5,970),"ms door S":(600,560),"pillar S":(690,520),"scr door S":(790,432),"scr wall":(1008,302)})),
}
S = 720 / 660  # scale of the pictures the rooms were picked on
ROOMS = {
"v09_002 Microsoft":([((1,0),(370,1063)),((1,1),(410,874)),((1,2),(436,765)),((1,3),(450,694)),((0,0),(83,1003)),((0,1),(195,840)),((0,2),(262,744)),((0,3),(308,681))],
  dict(E_wall=(500,503),SE_corner=(567,503),S_wall=(655,905),table_corner=(75,877),table2=(240,690),E_table_leg=(395,543)),0),
"v02_006 Scratch":([((0,0),(303,1103)),((0,1),(205,903)),((0,2),(148,785)),((0,3),(108,708)),((0,4),(75,645)),((1,0),(560,978)),((1,1),(415,830)),((1,2),(318,738))],
  dict(E_wall=(10,503),table_leg=(625,950),table_leg2=(360,715)),-.4),
"v04_010 Director":([((0,0),(340,1140)),((0,1),(278,918)),((0,2),(235,793)),((0,3),(210,708)),((1,0),(635,1065)),((1,1),(495,877)),((1,2),(415,763)),((1,3),(370,690))],
  dict(N_wall=(150,527),NW=(72,527),W_wall=(18,1000),NE=(578,522),table_SW=(315,660),table_SE=(543,638)),-.3),
"v06_003 Meta":([((0,0),(215,882)),((0,1),(325,745)),((0,2),(393,660)),((0,3),(445,600)),((1,0),(475,970)),((1,1),(535,797)),((1,2),(577,690)),((1,3),(605,622)),((-1,1),(157,705))],
  dict(N_wall=(390,432),N_wall2=(570,441),NW=(265,424)),.4),
"v08_038 Claude":([((1,0),(335,1105)),((1,1),(333,867)),((1,2),(332,738)),((1,3),(331,652)),((1,4),(330,593)),((1,5),(330,553)),((1,6),(329,518)),((0,2),(143,730)),((0,3),(173,648)),((0,4),(195,592))],
  dict(S_wall=(330,467),W_wall1=(523,740),W_wall2=(568,877),glass_end=(445,655)),0),
"v07_004 Apple":([((1,0),(222,1068)),((1,1),(218,862)),((1,2),(215,740)),((1,3),(213,658)),((1,4),(211,605)),((1,5),(210,565)),((1,6),(209,537)),((0,2),(15,738)),((0,3),(50,655)),((0,4),(80,602))],
  dict(S_wall=(205,472),W_wall=(325,595),pilaster=(265,525)),0),
}
# frame: (looks to, point, plan x, plan y)
ANCHOR = {
    "v08_000.5": ("n", "claude NW corner", 2.86, -2.30),
    "v08_018": ("e", "pillar NW", 7.36, -2.00),
    "v10_061": ("w", "claude NW", 2.86, -2.30),
    "v10_066": ("n", "microsoft NW corner", 12.40, 5.20),
    "v01_022": ("n", "meta door E", 11.46, 6.30),
    "v01_003": ("s", "scratch SW corner", 12.40, -2.51),
    "v05_071": ("w", "apple NE corner", 11.20, -2.30),
    "v09_002 Microsoft": ("e", "SE_corner", 19.60, 1.51),
    "v04_010 Director": ("n", "NW", 15.86, 12.12),
    "v06_003 Meta": ("n", "NW", 7.46, 12.12),
    "v08_038 Claude": ("s", "S_wall", 3.55, -8.55),
    "v07_004 Apple": ("s", "S_wall", 8.60, -8.55),
}
TURN = {"n": 0, "w": 90, "s": 180, "e": -90}


def report(name, p, rms, points):
    print(f"{name}: rms {rms:.1f} px, camera {p[4]:.2f} m high, pitch {np.degrees(p[1]):.1f}")
    at = {k: a.on_plane(p, [np.array(uv, float)], 2, 0)[0][:2] for k, uv in points.items()}
    look, ref, x, y = ANCHOR.get(name, ("n", None, 0, 0))
    t = np.radians(TURN[look])
    rot = np.array([[np.cos(t), -np.sin(t)], [np.sin(t), np.cos(t)]])
    move = np.array([x, y]) - rot @ at[ref] if ref else np.zeros(2)
    for k, v in at.items():
        q = rot @ v + move
        print(f"    {k:22s} {q[0]:7.2f} {q[1]:7.2f}")
    if ref:
        q = rot @ p[5:7] + move
        print(f'    "{name.split()[0]}": ({q[0]:.2f}, {q[1]:.2f}, {p[4]:.2f}, {TURN[look] + np.degrees(p[3]):.1f}, {np.degrees(p[1]):.1f}, {p[0]:.0f}, 720, 1280, F),  # roll {np.degrees(p[2]):.1f}')


def main():
    names = list(FRAMES)
    grid = {k: np.array([(i * a.TILE, j * a.TILE, 0) for i, j in v[0]]) for k, v in FRAMES.items()}
    seen = {k: np.array(list(v[0].values())) for k, v in FRAMES.items()}
    cam = lambda q, i: np.r_[q[0] * 1000, q[1 + 6 * i:7 + 6 * i]]
    yaw = {"v10_050": -0.8, "v01_022": -0.2}
    start = [1.0]
    for k in names:
        start += [0.5, 0, yaw.get(k, 0), 1.5, 0.5, -1.5]
    q, rms = a.fit(lambda q: np.concatenate([(a.project(cam(q, i), grid[k]) - seen[k]).ravel() for i, k in enumerate(names)]), start, 600)
    focal = q[0] * 1000
    print(f"shared focal length {focal:.1f} px, rms {rms:.1f} px over {len(names)} frames")
    for i, k in enumerate(names):
        p = cam(q, i)
        report(k, p, np.sqrt(((a.project(p, grid[k]) - seen[k]) ** 2).sum(1).mean()), FRAMES[k][1])
    for k, (picks, points, yaw0) in ROOMS.items():
        g, u = np.array([(i * a.TILE, j * a.TILE, 0) for (i, j), _ in picks]), np.array([p for _, p in picks]) * S
        fun = lambda q, g=g, u=u: (a.project(np.r_[focal, q], g) - u).ravel()
        q, rms = min((a.fit(fun, [pitch, 0, yaw0 + y, 1.4, 0.4, -1.5], 300) for pitch in (0.2, 0.5) for y in (-0.3, 0, 0.3)), key=lambda r: r[1])
        report(k, np.r_[focal, q], rms, {n: np.array(v) * S for n, v in points.items()})


main()
