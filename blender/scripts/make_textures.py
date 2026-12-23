"""Generates every tileable PBR texture used by the academy (deterministic, no third-party images).

Usage: blender -b --factory-startup --python-exit-code 2 --python make_textures.py -- <output-dir>
"""
import os
import sys

import bpy
import numpy as np

OUT = sys.argv[sys.argv.index("--") + 1]
os.makedirs(OUT, exist_ok=True)
N = 1024
rng = np.random.default_rng(2026)


def noise(beta, n=N, stretch=(1, 1), lo=0):
    """Tileable 1/f^beta noise normalised to 0..1 (stretch >1 elongates along that axis)."""
    fy = np.fft.fftfreq(n)[:, None] * n * stretch[1]
    fx = np.fft.rfftfreq(n)[None, :] * n * stretch[0]
    r = np.sqrt(fx**2 + fy**2)
    r[0, 0] = 1
    amp = r ** (-beta)
    amp[r < lo] = 0
    amp[0, 0] = 0
    a = np.fft.irfft2(np.fft.rfft2(rng.standard_normal((n, n))) * amp, s=(n, n))
    p, q = np.percentile(a, (0.5, 99.5))
    return np.clip((a - p) / (q - p), 0, 1)


def mix(a, b, t):
    t = t[..., None] if t.ndim == 2 else t
    return np.asarray(a, float) * (1 - t) + np.asarray(b, float) * t


def save(name, rgb, quality=90):
    """rgb: HxWx3 in 0..1 (already display/encoded values), row 0 = top."""
    if rgb.ndim == 2:
        rgb = np.repeat(rgb[..., None], 3, 2)
    h, w, _ = rgb.shape
    img = bpy.data.images.new(name, w, h, alpha=False)
    px = np.ones((h, w, 4), np.float32)
    px[..., :3] = np.clip(rgb[::-1], 0, 1)
    img.pixels.foreach_set(px.ravel())
    img.filepath_raw = os.path.join(OUT, name + ".jpg")
    img.file_format = "JPEG"
    img.save(quality=quality)
    print("texture", name)


def normal(height, strength):
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * strength
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * strength
    n = np.stack([-dx, dy, np.ones_like(height)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True) * 0.5 + 0.5


def c(*rgb):
    return np.array(rgb, float) / 255


def grid(n_u, n_v, width_u, width_v, offset_rows=False):
    """Joint mask (1 on joints) and per-cell random value."""
    y, x = np.mgrid[0:N, 0:N] / N
    v = y * n_v
    row = np.floor(v).astype(int)
    u = x * n_u + (0.5 * (row % 2) if offset_rows else 0)
    colm = np.floor(u).astype(int) % n_u
    du = np.minimum(u % 1, 1 - u % 1) / n_u
    dv = np.minimum(v % 1, 1 - v % 1) / n_v
    soft = lambda d, w: np.clip(1.5 - d / w, 0, 1)
    joint = np.maximum(soft(du, width_u / 2), soft(dv, width_v / 2))
    cell = rng.random((n_v + 1, n_u + 1))[row, colm]
    return joint, cell


def bandpass(lo, hi):
    """Tileable noise that only contains details between lo and hi cycles per texture."""
    fy, fx = np.fft.fftfreq(N)[:, None] * N, np.fft.rfftfreq(N)[None, :] * N
    r = np.sqrt(fx**2 + fy**2)
    amp = np.exp(-((np.log(np.maximum(r, 1e-6) / np.sqrt(lo * hi)) / np.log(hi / lo) * 2) ** 2))
    a = np.fft.irfft2(np.fft.rfft2(rng.standard_normal((N, N))) * amp, s=(N, N))
    return np.clip(np.argsort(np.argsort(a.ravel())).reshape(N, N) / N**2, 0, 1)  # equalised


def per_tile(field, k):
    """Cuts the field into k x k tiles that each show another part of it, so clouds stop at the joints as in photo 04."""
    s, out = N // k, np.empty_like(field)
    for i in range(k):
        for j in range(k):
            f = np.roll(field, (int(rng.integers(N)), int(rng.integers(N))), (0, 1))[:s, :s]
            out[i * s:(i + 1) * s, j * s:(j + 1) * s] = f if rng.random() < 0.5 else f[::-1, ::-1]
    return out


# concrete-look porcelain floor, 4 x 4 tiles of 0.6 m: soft clouds, mottled patches, fine scratches (photo 04)
N = 2048
cloud = per_tile(noise(1.75, N), 4)
patch = per_tile(noise(1.15, N, lo=8), 4)
patch = np.clip((patch - 0.42) * 2.6, 0, 1) * np.clip((cloud - 0.25) * 1.6, 0, 1)
fine = noise(0.55, N, lo=60)
scratch = np.clip((per_tile(noise(0.9, N, (1, 9), lo=20), 4) - 0.70) * 3, 0, 1) + np.clip((per_tile(noise(0.9, N, (9, 1), lo=20), 4) - 0.72) * 3, 0, 1)
joint, cell = grid(4, 4, 0.0015, 0.0015)
t = np.clip(0.12 + 0.56 * cloud + 0.22 * patch + 0.13 * fine + 0.07 * scratch + 0.07 * (cell - 0.5), 0, 1)
base = mix(c(108, 99, 94), c(174, 164, 157), t)
base = base * (1 + (per_tile(noise(1.6, N), 4)[..., None] - 0.5) * np.array([0.045, 0.0, -0.03]))  # slight warm / lavender drift
save("T_ConcreteTile_BaseColor", mix(base, c(92, 82, 76), np.clip(joint * 1.2, 0, 1)), 88)
half = lambda a: (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4
cloud, patch, fine, scratch, joint = (half(a) for a in (cloud, patch, fine, scratch, joint))
save("T_ConcreteTile_Roughness", np.clip(0.44 + 0.12 * (1 - cloud) - 0.07 * patch + 0.05 * fine + 0.3 * joint, 0, 1))
save("T_ConcreteTile_Normal", normal(0.10 * cloud + 0.05 * patch + 0.04 * fine - joint * 0.9, 1.2), 93)
N = 1024
cloud = noise(1.5)
# the same material without joints: skirtings, risers
save("T_Concrete_BaseColor", mix(c(134, 126, 119), c(184, 176, 168), 0.6 * noise(1.5) + 0.25 * noise(0.8) + 0.15 * cloud))
# black stone tile, 2 x 2
joint, cell = grid(2, 2, 0.003, 0.003)
save("T_BlackTile_BaseColor", mix(mix(c(38, 38, 40), c(60, 60, 62), 0.7 * noise(1.4) + 0.3 * noise(0.8)) * (0.95 + 0.1 * cell[..., None]), c(105, 102, 96), joint * 0.7))
# grey granite treads: worm-like dark and light grains of 5-8 mm (photo 13, close-up of the lowest tread)
rank = lambda a: np.argsort(np.argsort(a.ravel())).reshape(N, N) / N**2
g = rank(0.8 * noise(0.35, lo=22) + 0.45 * bandpass(18, 90) + 0.35 * bandpass(90, 300))  # wide band: a narrow one looks like a labyrinth
h = rank(noise(0.5, lo=30) + 0.4 * bandpass(80, 260))
soft = lambda a, e, w=0.05: np.clip((a - e) / w + 0.5, 0, 1)
gran = mix(c(58, 62, 66), c(160, 163, 159), soft(g, 0.50, 0.30))
gran = mix(gran, c(108, 111, 111), soft(h, 0.66, 0.12) * 0.6)
gran = mix(gran, c(40, 43, 47), soft(h, 0.91, 0.04))
save("T_Granite_BaseColor", gran * (0.94 + 0.10 * noise(1.2)[..., None]), 85)
# beige woven wall panel
y, x = np.mgrid[0:N, 0:N]
weave = 0.5 + 0.25 * np.sin(x * 2 * np.pi * 128 / N) * (0.5 + noise(0.9, stretch=(1, 12))) + 0.25 * np.sin(y * 2 * np.pi * 128 / N) * (0.5 + noise(0.9, stretch=(12, 1)))
thread = 0.5 * noise(0.8, stretch=(1, 30)) + 0.5 * noise(0.8, stretch=(30, 1))
save("T_BeigePanel_BaseColor", mix(c(160, 139, 126), c(196, 176, 162), np.clip(0.45 * weave + 0.55 * thread, 0, 1)))
save("T_BeigePanel_Normal", normal(weave * 0.35 + thread * 0.5, 1.0), 90)
# brown wood panel, vertical grain
grain = 0.6 * noise(0.6, stretch=(1, 40), lo=24) + 0.4 * noise(0.4, stretch=(1, 80), lo=60)  # lo: no broad bands, they read as curtain folds
save("T_WoodPanel_BaseColor", mix(c(74, 57, 50), c(106, 83, 73), grain))
save("T_WoodPanel_Roughness", 0.42 + 0.16 * grain)
save("T_WalnutTop_BaseColor", mix(c(78, 48, 34), c(128, 86, 62), (0.65 * noise(1.0, stretch=(26, 1)) + 0.35 * noise(0.6, stretch=(60, 1)))))
# off-white split brick: 4 x 12 courses over 1.0 x 0.84 m
joint, cell = grid(4, 12, 0.010, 0.012, True)
rough = noise(1.1)
save("T_Brick_BaseColor", mix(mix(c(196, 182, 168), c(224, 213, 200), 0.5 * cell + 0.5 * rough), c(92, 82, 74), joint))
save("T_Brick_Normal", normal((1 - joint) * 1.0 + 0.35 * rough + 0.25 * cell, 2.4), 92)
# street pavers: basket weave, pairs of 2:1 blocks turned by 90 degrees (photos 12, 15)
y, x = np.mgrid[0:N, 0:N] / N * 6
ix, iy, fx, fy = np.floor(x).astype(int), np.floor(y).astype(int), x % 1, y % 1
flip = (ix + iy) % 2 == 0
a, b = np.where(flip, fx, fy), np.where(flip, fy, fx)
half = (b > 0.5).astype(int)
edge = np.minimum(np.minimum(a, 1 - a), np.minimum((b * 2) % 1, 1 - (b * 2) % 1) / 2) + 0.03 * (noise(1.0) - 0.5)
joint = np.clip(1.5 - edge / 0.022, 0, 1)
cell = rng.random((6, 6, 2))[iy, ix, half]
save("T_Paver_BaseColor", mix(mix(c(80, 74, 68), c(158, 148, 136), 0.6 * cell**1.2 + 0.4 * noise(1.0)), c(66, 60, 54), joint))
save("T_Paver_Normal", normal((1 - joint) + 0.3 * noise(1.0), 2.0), 90)
# artificial moss / hedge
m = noise(0.6, lo=14)
save("T_Moss_BaseColor", mix(c(16, 34, 14), c(88, 122, 62), m))
save("T_Moss_Normal", normal(m, 6.0), 90)
