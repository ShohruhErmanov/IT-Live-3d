"""Single-view metrology used to size the academy from the reference photos.

Usage (no Blender UI needed, numpy only): <blender>/4.5/python/bin/python analyze_references.py [report.json]

Method: corners of the square floor tiles were picked by hand in photos 01, 04, 05 and 06 (pixel positions below, 922 x 2000 px
copies). One shared focal length and one camera pose per photo are fitted so that a regular 0.60 m grid projects onto them.
The absolute scale is an ASSUMPTION: if the real tile is not 0.60 m, every length scales by (real tile / 0.60).
Heights are read on vertical planes whose floor line is known, and are cross-checked between photos.
Photo 08 (kitchen) is fitted separately with the shared focal length. Photo 13 (lower stair flight) gives proportions only.
"""
import json
import sys

import numpy as np

TILE, W, H = 0.60, 922, 2000


def rays(p, uv):
    """World directions of pixels for a camera (focal, pitch down, roll, yaw)."""
    f, pitch, roll, yaw = p
    uv = np.atleast_2d(uv).astype(float)
    x, y = (uv[:, 0] - W / 2) / f, -(uv[:, 1] - H / 2) / f
    c, s = np.cos(roll), np.sin(roll)
    x, y = c * x - s * y, s * x + c * y
    c, s = np.cos(pitch), np.sin(pitch)
    d = np.stack([x, c + s * y, -s + c * y], 1)
    c, s = np.cos(yaw), np.sin(yaw)
    return np.stack([c * d[:, 0] - s * d[:, 1], s * d[:, 0] + c * d[:, 1], d[:, 2]], 1)


def project(p, xyz):
    f, pitch, roll, yaw, h, px, py = p
    q = np.atleast_2d(xyz).astype(float) - [px, py, h]
    c, s = np.cos(-yaw), np.sin(-yaw)
    a, b, z = c * q[:, 0] - s * q[:, 1], s * q[:, 0] + c * q[:, 1], q[:, 2]
    c, s = np.cos(pitch), np.sin(pitch)
    depth, up = c * b - s * z, s * b + c * z
    x, y = a / depth, up / depth
    c, s = np.cos(-roll), np.sin(-roll)
    x, y = c * x - s * y, s * x + c * y
    return np.stack([W / 2 + f * x, H / 2 - f * y], 1)


def on_plane(p, uv, axis, value):
    """Intersects pixel rays with the plane axis = value (0 = x, 1 = y, 2 = z)."""
    d = rays(p[:4], uv)
    o = np.array([p[5], p[6], p[4]])
    return o + ((value - o[axis]) / d[:, axis])[:, None] * d


def fit(fun, p, steps=400):
    """Small Levenberg-Marquardt solver, returns parameters and rms reprojection error in pixels."""
    p, lam = np.array(p, float), 1e-2
    r = fun(p)
    for _ in range(steps):
        e = 1e-6 * np.maximum(1, np.abs(p))
        J = np.array([(fun(p + np.eye(len(p))[i] * e[i]) - r) / e[i] for i in range(len(p))]).T
        A = J.T @ J
        q = p + np.linalg.solve(A + lam * np.diag(np.diag(A) + 1e-9), -J.T @ r)
        rq = fun(q)
        p, r, lam = (q, rq, lam * 0.3) if rq @ rq < r @ r else (p, r, min(lam * 4, 1e9))
    return p, float(np.sqrt(r @ r / len(r) * 2))


def crop(scale, ox, oy):
    """Picks were made on enlarged crops: converts crop pixels to photo pixels."""
    return lambda pts: [((x - ox) / scale, y / scale + oy) for x, y in pts]


a, b, c, d = crop(1.334, 0, 900), crop(1.466, 1201, 1000), crop(1.364, 0, 900), crop(1.364, 1229, 900)
# photo: {tile column: (first row index, picks from near to far)}
PICKS = {
    5: {0: (0, a([(22, 1320), (177, 933), (263, 698), (323, 543), (367, 437), (400, 357)])), 1: (0, a([(680, 1325), (659, 933), (648, 702), (640, 545), (636, 438), (631, 357), (629, 295)])),
        2: (1, a([(1143, 940), (1033, 705), (957, 548), (908, 440)]))},
    4: {0: (1, b([(1367, 568), (1558, 422), (1715, 318), (1810, 235)])), 1: (0, b([(1531, 880), (1740, 630), (1884, 464), (1980, 347), (2068, 245)])),
        2: (0, b([(2060, 993), (2172, 705), (2243, 516), (2296, 385), (2343, 262)]))},
    6: {0: (0, c([(463, 1368), (470, 911), (474, 652), (478, 485), (480, 370), (482, 283)])), 1: (0, c([(1187, 1317), (999, 883), (887, 634), (820, 473), (765, 361), (735, 275)])),
        2: (3, c([(1157, 463), (1054, 355), (975, 270)]))},
    1: {0: (1, d([(1368, 781)])), 1: (0, d([(1785, 1080), (1817, 781), (1837, 601), (1850, 480), (1859, 393), (1866, 325), (1871, 270)])),
        2: (0, d([(2385, 1094), (2270, 791), (2200, 607), (2152, 484), (2118, 396), (2097, 326), (2075, 272)]))},
}
# (photo, wall plane y in that photo's local frame, label, pixel)
HEIGHTS = [
    (6, 3.32, "glass top", (470, 122)), (6, 3.32, "door top", (355, 445)), (6, 3.32, "red band top", (480, 705)), (6, 3.32, "red band bottom", (480, 768)),
    (6, 3.32, "door handle top", (567, 668)), (6, 3.32, "door handle bottom", (567, 846)), (6, 3.32, "concrete upstand top", (290, 1010)),
    (1, 7.52, "kitchen door top", (490, 503)), (1, 7.52, "beige panel top", (365, 637)),
    (5, 7.00, "frosted film top", (450, 650)), (5, 7.00, "glass top", (450, 500)), (5, 7.00, "red band top", (450, 775)), (5, 7.00, "red band bottom", (450, 806)),
]

# photo 08: joint corners along one longitudinal joint (rows 0-5) and single points on transverse joints ((pixel), row)
KITCHEN_CORNERS = [(335, 1695.7), (387.7, 1507.3), (426.7, 1384), (448.3, 1297.7), (466.7, 1235.7), (480, 1188.3)]
KITCHEN_ROWS = [((190, 1688), 0), ((715, 1720), 0), ((255, 1501.5), 1), ((686, 1524.3), 1), ((640, 1310), 3), ((620, 1242), 4)]
# photo 13, picks on a 2x crop from y = 900: {riser index: pixel}; nosings (top edge) and riser feet, left and right wall
STAIR = {
    (0, "nose"): {1: (118, 950), 2: (243, 657), 3: (333, 440), 4: (402, 265), 5: (453, 124), 6: (497, 14)},
    (0, "foot"): {1: (128, 1093), 2: (248, 775), 3: (337, 547), 4: (405, 368), 5: (455, 218), 6: (500, 98)},
    (1, "nose"): {0: (1762, 1360), 1: (1635, 957), 2: (1538, 672), 3: (1467, 457), 4: (1412, 282), 5: (1369, 145), 6: (1334, 27)},
    (1, "foot"): {0: (1750, 1520), 1: (1628, 1098), 2: (1533, 787), 3: (1465, 562), 4: (1412, 385), 5: (1367, 235), 6: (1332, 115)},
}
STAIR_W = 1.45


def kitchen(focal):
    """Pose of photo 08 on its own tile grid."""
    grid = np.array([(0, TILE * i, 0) for i in range(6)])

    def error(q):
        p = np.r_[focal, q]
        return np.r_[(project(p, grid) - KITCHEN_CORNERS).ravel(), [on_plane(p, [uv], 1, TILE * i)[0, 2] * 400 for uv, i in KITCHEN_ROWS]]

    return fit(error, [0.13, 0, 0, 1.4, 0.3, -1.5])


def stair(focal):
    """Going, riser and nosing of the lower flight for a given focal length, assuming its width."""
    keys = [(side, kind, k, (u / 2, 900 + v / 2)) for (side, kind), d in STAIR.items() for k, (u, v) in d.items()]
    uv = np.array([k[3] for k in keys])

    def error(q):
        going, riser, nose = q[:3]
        xyz = [(s * STAIR_W, k * going - (nose if t == "nose" else 0), (k + (t == "nose")) * riser) for s, t, k, _ in keys]
        return (project(np.r_[focal, q[3:]], xyz) - uv).ravel()

    return fit(error, [0.28, 0.165, 0.02, 0.2, 0, 0, 1.6, 0.7, -1.5])


def main():
    data, order = {}, [5, 4, 6, 1]
    for k in order:
        xy = [((col * TILE, (first + j) * TILE, 0.0), uv) for col, (first, pts) in PICKS[k].items() for j, uv in enumerate(pts)]
        data[k] = np.array([p for p, _ in xy]), np.array([u for _, u in xy])
    cam = lambda q, n: np.r_[q[0] * 1000, q[1 + 6 * n:7 + 6 * n]]
    start = [1.45]
    for k in order:
        start += [0.25, 0, {4: -0.5, 6: 0.1}.get(k, 0), 1.5, 0.6, -1.3]
    q, rms = fit(lambda q: np.concatenate([(project(cam(q, n), data[k][0]) - data[k][1]).ravel() for n, k in enumerate(order)]), start)
    report = dict(assumed_tile_m=TILE, focal_px=round(q[0] * 1000, 1), rms_px=round(rms, 2), photos={}, heights_m=[])
    print(f"focal {q[0] * 1000:.0f} px, rms {rms:.2f} px over {sum(len(v[0]) for v in data.values())} tile corners")
    for n, k in enumerate(order):
        p = cam(q, n)
        e = float(np.sqrt(((project(p, data[k][0]) - data[k][1]) ** 2).sum(1).mean()))
        report["photos"][f"ref-{k:02d}"] = dict(rms_px=round(e, 2), pitch_deg=round(float(np.degrees(p[1])), 2), yaw_deg=round(float(np.degrees(p[3])), 2), camera_height_m=round(float(p[4]), 2))
        print(f"  ref-{k:02d}: rms {e:.1f} px, pitch {np.degrees(p[1]):.1f} deg, camera height {p[4]:.2f} m")
    for k, y, label, uv in HEIGHTS:
        z = float(on_plane(cam(q, order.index(k)), [uv], 1, y)[0, 2])
        report["heights_m"].append(dict(photo=f"ref-{k:02d}", item=label, height=round(z, 2)))
        print(f"  ref-{k:02d} {label:22s} {z:.2f} m")
    k, e = kitchen(q[0] * 1000)
    report["photos"]["ref-08"] = dict(rms_px=round(e, 2), pitch_deg=round(float(np.degrees(k[0])), 2), yaw_deg=round(float(np.degrees(k[2])), 2), camera_height_m=round(float(k[3]), 2))
    print(f"  ref-08: rms {e:.1f} px, pitch {np.degrees(k[0]):.1f} deg, camera height {k[3]:.2f} m (separate fit)")
    report["stair_ref13"] = []
    for f in (750, 860, 1000):  # wide lens of unknown focal length: riser / width barely depends on it, going / riser does
        s, e = stair(f)
        report["stair_ref13"].append(dict(focal_px=f, rms_px=round(e, 2), width_m=STAIR_W, going_m=round(float(s[0]), 3), riser_m=round(float(s[1]), 3), camera_height_m=round(float(s[6]), 2)))
        print(f"  ref-13 stair, focal {f}: rms {e:.1f} px, going {s[0]:.3f}, riser {s[1]:.3f} m for a width of {STAIR_W} m")
    if len(sys.argv) > 1 and sys.argv[-1].endswith(".json"):
        with open(sys.argv[-1], "w", encoding="utf8") as f:
            json.dump(report, f, indent=2)


if __name__ == "__main__":
    main()
