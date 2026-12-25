"""Quality gate for the academy scene and its GLB exports.

Usage: blender -b --factory-startup --python-exit-code 2 --python validate_scene.py -- <academy_master.blend> <exports-dir> [report.json]
Exit code 1 when a check fails. Every GLB is re-imported into an empty scene and measured there, not trusted from export logs.
"""
import json
import math
import os
import re
import sys

import bpy
from mathutils import Vector

ANCHORS = {"academy_entrance", "visitor_spawn", "reception_spawn", "reception_interaction", "salesperson_spawn", "classroom_01_spawn", "classroom_02_spawn", "classroom_03_spawn",
           "hr_room_spawn", "room_07_spawn", "kitchen_spawn",
           "apple_room_spawn", "microsoft_room_spawn", "google_room_spawn", "meta_room_spawn"}
FORBIDDEN = {"parent_consultation_spawn": "no such room in the photos", "project_gallery_spawn": "no such room in the photos"}
COLS = {"COL_Architecture", "COL_Exterior", "COL_Furniture", "COL_Electronics", "COL_Decoration", "COL_Branding", "COL_Lighting", "COL_Cameras", "COL_Markers"}
VIEWS = {"exterior_front", "exterior_perspective", "entrance", "hall_reception", "corridor_main", "study_room_wide", "kitchen"}
PREFIX = {"MESH": "GEO_", "LIGHT": "LGT_", "CAMERA": "CAM_"}
BUDGET = {"exterior": (400_000, 120, 20e6), "academy": (1_600_000, 480, 60e6)}  # scene-config desktop tiers; the combined file = exterior + interior
INTERIOR = (500_000, 150, 25e6)
results = []


def check(name, ok, detail=""):
    results.append(dict(check=name, passed=bool(ok), detail=str(detail)))
    print(f"[{'PASS' if ok else 'FAIL'}] {name}{' - ' + str(detail) if detail != '' else ''}")


def bounds(objs):
    pts = [o.matrix_world @ v.co for o in objs for v in o.data.vertices]
    return [min(p[i] for p in pts) for i in range(3)], [max(p[i] for p in pts) for i in range(3)]


def mesh_problems(objs):
    bad = dict(empty=[], nan=[], degenerate=0, noslot=[], nouv=[])
    for me in {o.data for o in objs}:
        if not me.polygons:
            bad["empty"].append(me.name)
        if any(not math.isfinite(c) for v in me.vertices for c in v.co):
            bad["nan"].append(me.name)
        bad["degenerate"] += sum(1 for p in me.polygons if p.area < 1e-9)
        if not me.materials or any(m is None for m in me.materials) or any(p.material_index >= len(me.materials) for p in me.polygons):
            bad["noslot"].append(me.name)
        if not me.uv_layers:
            bad["nouv"].append(me.name)
    return bad


def master(path):
    check("master blend exists", os.path.exists(path), path)
    bpy.ops.wm.open_mainfile(filepath=path)
    sc = bpy.context.scene
    objs = list(sc.objects)
    meshes = [o for o in objs if o.type == "MESH"]
    check("master opens", sc.name == "SCN_AcademyMaster", f"{len(objs)} objects, {len(meshes)} meshes")
    check("units are metres, scale 1", sc.unit_settings.system == "METRIC" and sc.unit_settings.scale_length == 1)
    check("collections present", COLS <= {c.name for c in bpy.data.collections})
    bad = [o.name for o in objs if o.type in PREFIX and not o.name.startswith(PREFIX[o.type])]
    bad += [o.name for o in objs if not o.name.isascii() or re.search(r"\.\d{3}$", o.name) or re.match(r"(Cube|Plane|Cylinder)", o.name)]
    check("object names follow the standard", not bad, bad[:5] or "")
    check("materials are named MAT_*", all(m.name.startswith("MAT_") and not re.search(r"\.\d{3}$", m.name) for m in bpy.data.materials))
    check("object scale applied", all((o.scale - Vector((1, 1, 1))).length < 1e-6 for o in meshes))
    p = mesh_problems(meshes)
    check("no empty / NaN meshes", not p["empty"] and not p["nan"], p["empty"] + p["nan"] or "")
    check("no degenerate faces", p["degenerate"] == 0, p["degenerate"])
    check("every face has a material", not p["noslot"], p["noslot"][:5] or "")
    check("every mesh has UVs", not p["nouv"], p["nouv"][:5] or "")
    imgs = [i for i in bpy.data.images if i.source == "FILE"]
    miss = [i.name for i in imgs if not os.path.exists(bpy.path.abspath(i.filepath))]
    check("textures found on disk, relative paths", imgs and not miss and all(i.filepath.startswith("//") for i in imgs), miss or f"{len(imgs)} images")
    cams = {o.name[4:] for o in objs if o.type == "CAMERA"}
    check("presentation cameras present", VIEWS <= cams, f"{len(cams)} cameras")
    check("lights present", sum(o.type == "LIGHT" for o in objs) >= 10, sum(o.type == "LIGHT" for o in objs))
    marks = {o.name for o in objs if o.type == "EMPTY"}
    check("anchors complete", marks == ANCHORS, sorted(marks ^ ANCHORS) or f"{len(marks)} anchors")
    check("no anchors for rooms without evidence", not marks & set(FORBIDDEN))
    dg = bpy.context.evaluated_depsgraph_get()
    air = []
    for o in objs:
        if o.type == "EMPTY" and "spawn" in o.name:
            hit, loc, *_ = sc.ray_cast(dg, o.location + Vector((0, 0, 0.5)), Vector((0, 0, -1)))
            if not hit or abs(loc.z - o.location.z) > 0.03:
                air.append(o.name)
            for k in range(12):  # a visitor of 0.2 m radius fits here at chest height
                a = k * math.pi / 6
                h, l, *_ = sc.ray_cast(dg, o.location + Vector((0, 0, 1.2)), Vector((math.cos(a), math.sin(a), 0)), distance=0.2)
                if h:
                    air.append(o.name + " blocked")
                    break
    check("spawn anchors stand on a floor with free space", not air, air or "")
    check("evidence tags on all geometry", all(o.get("itla_evidence") and o.get("itla_zone") for o in meshes))
    lo, hi = bounds([o for o in meshes if o["itla_zone"] == "hall" and o.name.startswith("GEO_Floor")])
    check("hall floor level is 3.80 m", abs(lo[2] - 3.78) < 0.03 and abs(hi[2] - 3.8) < 0.01, f"{lo[2]:.2f}..{hi[2]:.2f}")
    zones = {}
    for z in ("exterior", "stairs", "hall", "study-room", "kitchen", "rooms-south", "rooms-east", "rooms-north", "back-rooms"):
        zs = [o for o in meshes if o["itla_zone"] == z]
        zones[z] = (bounds(zs), sum(len(p.vertices) - 2 for o in zs for p in o.data.polygons))
    return zones


def glb(path, zones):
    name = os.path.splitext(os.path.basename(path))[0]
    kind = os.path.basename(os.path.dirname(path))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    tris = sum(len(p.vertices) - 2 for o in meshes for p in o.data.polygons)
    draws = sum(len(o.data.materials) for o in meshes)
    size = os.path.getsize(path)
    images = [i for i in bpy.data.images if i.size[0]]
    p = mesh_problems(meshes)
    msg, ok = [], bool(meshes) and tris > 0 and not p["empty"] and not p["nan"] and not p["noslot"]
    ok &= all(i.size[0] <= 2048 for i in images)
    lo, hi = bounds(meshes)
    want = zones.get(name) if kind == "rooms" else None
    if want:
        (wlo, whi), wt = want
        same = all(abs(a - b) < 0.005 for a, b in zip(lo + hi, wlo + whi))
        ok &= same and tris == wt
        msg += [] if same and tris == wt else [f"differs from source: tris {tris}/{wt}"]
    if kind == "academy":
        ok &= {o.name for o in bpy.context.scene.objects if o.type == "EMPTY"} >= ANCHORS and tris == sum(z[1] for z in zones.values())
    if kind == "rooms":
        lit = all(len(o.data.uv_layers) == 2 and o.get("itla_light_scale", 0) > 0 for o in meshes)
        lit &= os.path.exists(path[:-4] + ".lightmap.webp")
        ok &= lit
        msg += [] if lit else ["lightmap missing"]
    b = BUDGET.get(name, INTERIOR) if kind != "assets" else (15_000, 8, 3e6)
    fits = tris <= b[0] and draws <= b[1] and size <= b[2]
    dims = " x ".join(f"{h - l:.2f}" for l, h in zip(lo, hi))
    check(f"GLB {kind}/{name}", ok and fits, f"{tris} tris, {draws} draw calls, {len(images)} images, {size / 1e6:.2f} MB, {dims} m{'' if fits else ' OVER BUDGET'} {' '.join(msg)}")


def main():
    a = sys.argv[sys.argv.index("--") + 1:]
    zones = master(os.path.abspath(a[0]))
    root = os.path.abspath(a[1])
    expected = [("rooms", z) for z in zones] + [("academy", "academy")]
    files = [os.path.join(root, d, n + ".glb") for d, n in expected]
    adir = os.path.join(root, "assets")
    files += [os.path.join(adir, f) for f in sorted(os.listdir(adir)) if f.endswith(".glb")] if os.path.isdir(adir) else []
    for f in files:
        if os.path.exists(f) and os.path.getsize(f) > 1000:
            glb(f, zones)
        else:
            check(f"GLB {f}", False, "missing or empty")
    failed = [r for r in results if not r["passed"]]
    print(f"VALIDATION {'FAILED' if failed else 'PASSED'}: {len(results) - len(failed)}/{len(results)} checks")
    if len(a) > 2:
        os.makedirs(os.path.dirname(os.path.abspath(a[2])), exist_ok=True)
        with open(a[2], "w", encoding="utf8") as f:
            json.dump(results, f, indent=2)
    sys.stdout.flush()
    os._exit(1 if failed else 0)


main()
