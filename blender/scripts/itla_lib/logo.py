"""iTlive wordmark traced from photos 04, 06 and 12 as convex 2D pieces.

Units: 1.0 = height of the "T". Returns {"it": [...], "live": [...], "dot": [...]}; each piece is a CCW polygon.
This is a tracing for the 3D scene. Replace with the academy's official vector logo when it is supplied.
"""
import math


def rect(x0, y0, x1, y1):
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


def circle(cx, cy, r, n=20):
    return [(cx + r * math.cos(2 * math.pi * i / n), cy + r * math.sin(2 * math.pi * i / n)) for i in range(n)]


def arc(cx, cy, r0, r1, a0, a1, n):
    out = []
    for i in range(n):
        p, q = (math.radians(a0 + (a1 - a0) * k / n) for k in (i, i + 1))
        out.append([(cx + r0 * math.cos(p), cy + r0 * math.sin(p)), (cx + r1 * math.cos(p), cy + r1 * math.sin(p)),
                    (cx + r1 * math.cos(q), cy + r1 * math.sin(q)), (cx + r0 * math.cos(q), cy + r0 * math.sin(q))])
    return out


def wordmark(w=0.135):
    """w = stroke width of "live" (0.135 on the red band, 0.19 on the facade letters)."""
    it = [rect(0.0, 0, 0.27, 0.70), rect(0.03, 0.755, 0.29, 1.0), rect(0.40, 0.755, 1.27, 1.0), rect(0.70, 0, 0.98, 0.76)]
    xh = 0.63
    live = [rect(1.39, 0, 1.39 + w, 0.96), rect(1.39, 0, 1.39 + w * 2.0, w * 0.85)]
    live += [rect(1.80, 0, 1.80 + w, xh), circle(1.80 + w / 2, 0.83, w * 0.62)]
    a, b, m = 2.02, 2.66, 2.34  # v
    k = w * 1.12
    live += [[(m - k / 2, 0), (m + k / 2, 0), (a + k, xh), (a, xh)], [(m - k / 2, 0), (m + k / 2, 0), (b, xh), (b - k, xh)]]
    cx, cy, r = 3.07, xh / 2, xh / 2 + 0.012  # e
    live += arc(cx, cy, r - w, r, 0, 318, 30) + [rect(cx - r + w * 0.6, cy - w * 0.36, cx + r, cy + w * 0.36)]
    return {"it": it, "live": live, "dot": [rect(3.46, 0.74, 3.64, 0.92)]}


WIDTH = 3.64
