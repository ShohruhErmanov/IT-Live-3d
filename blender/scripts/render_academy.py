"""Renders cameras of academy_master.blend with Cycles (GPU when available).

Usage: blender -b <academy_master.blend> --python-exit-code 2 --python render_academy.py -- <out-dir> [--match] [--samples N] [--scale PCT] [names...]
"""
import os
import sys
import time

import bpy

a = sys.argv[sys.argv.index("--") + 1:]
out = os.path.abspath(a.pop(0))
def opt(k, d):
    if k in a:
        i = a.index(k)
        v = a[i + 1]
        del a[i:i + 2]
        return int(v)
    return d
samples, scale = opt("--samples", 160), opt("--scale", 100)
match = "--match" in a
names = [n for n in a if n != "--match"]
sc = bpy.context.scene
prefs = bpy.context.preferences.addons["cycles"].preferences
sc.cycles.device = "CPU"
for kind in ("OPTIX", "CUDA", "HIP", "METAL", "ONEAPI"):
    try:
        prefs.compute_device_type = kind
    except TypeError:
        continue
    prefs.get_devices()
    gpu = [d for d in prefs.devices if d.type == kind]
    if gpu:
        for d in prefs.devices:
            d.use = d.type == kind
        sc.cycles.device = "GPU"
        break
print("device", sc.cycles.device, prefs.compute_device_type)
sc.cycles.samples = samples
sc.cycles.adaptive_threshold = 0.02
sc.render.use_persistent_data = True
sc.render.resolution_percentage = scale
sc.render.image_settings.file_format = "JPEG"
sc.render.image_settings.quality = 92
for cam in sorted((o for o in sc.objects if o.type == "CAMERA"), key=lambda o: o.name):
    is_match = cam.name.startswith("CAM_match_")
    n = cam.name.replace("CAM_match_", "").replace("CAM_", "")
    if is_match != match or (names and n not in names):
        continue
    sc.camera = cam
    sc.render.resolution_x, sc.render.resolution_y = cam["itla_res"] if is_match else (1920, 1080)
    hidden = tuple(p for p in cam.get("itla_hide", "").split(",") if p)
    for o in sc.objects:
        if o.type == "MESH":
            o.hide_render = bool(hidden) and o.name.startswith(hidden)
    folder = "previews" if is_match else cam.get("itla_folder", "interior")
    outside = folder == "exterior" or n == "ref12"
    sc.view_settings.exposure = -0.1 if outside else 0.7 if n in ("ref11", "ref13") else 0.15 + cam.get("itla_exposure", 0.0)
    sc.render.filepath = os.path.join(out, folder, ("match_" if is_match else "") + n + ".jpg")
    t = time.time()
    bpy.ops.render.render(write_still=True)
    print(f"RENDERED {n} {time.time() - t:.1f}s")
