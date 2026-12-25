"""Builds the whole academy from code and saves academy_master.blend.

Usage: blender -b --factory-startup --python-exit-code 2 --python build_academy.py -- <output.blend>
The .blend is a build product: change plan.py or a create_/setup_ script and rebuild instead of editing it by hand.
"""
import json
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
from create_architecture import DOORS, create_architecture  # noqa: E402
from create_furniture import create_furniture  # noqa: E402
from itla_lib import geo, plan  # noqa: E402
from setup_cameras import create_cameras  # noqa: E402
from setup_lighting import create_lighting  # noqa: E402
from setup_materials import create_materials  # noqa: E402

COLLECTIONS = ["COL_Architecture", "COL_Exterior", "COL_Furniture", "COL_Electronics", "COL_Decoration", "COL_Branding", "COL_Lighting", "COL_Cameras", "COL_Markers"]


def marker(name, loc, yaw, kind, room, evidence):
    o = bpy.data.objects.new(name, None)
    o.empty_display_type, o.empty_display_size = "SINGLE_ARROW", 0.4
    o.location = loc
    import math

    o.rotation_euler.z = math.radians(yaw)  # local -Y is the view direction
    o["itla_id"], o["itla_kind"], o["itla_room"], o["itla_evidence"], o["itla_zone"] = name, kind, room, evidence, "markers"
    geo.collection("COL_Markers").objects.link(o)


def markers():
    F = plan.F
    marker("academy_entrance", (-2.03, -9.4, 0), 180, "spawn", "exterior", "estimated")
    marker("visitor_spawn", (-0.45, -4.35, F), 90, "spawn", "hall", "estimated")
    marker("reception_spawn", (-0.02, -4.75, F), 0, "spawn", "reception", "estimated")
    marker("reception_interaction", (-0.02, plan.Y_G + 0.05, F + 1.1), 180, "interaction", "reception", "estimated")
    marker("salesperson_spawn", (2.30, -3.10, F), 180 + 25, "character-anchor", "hall", "provisional: placement is a product decision, not observed")
    marker("classroom_01_spawn", (*plan.east(plan.STUDY["x1"] - 0.58, 3.35), F), 135, "spawn", "study-room", "estimated")
    mid = lambda d: (d[0] + d[1]) / 2
    marker("classroom_02_spawn", (mid(plan.DOOR_CLAUDE), plan.Y_S - 1.0, F), 0, "spawn", "claude-room", "estimated")
    marker("classroom_03_spawn", (plan.X_HALL_E + 1.0, mid(plan.DOOR_SCRATCH), F), 90, "spawn", "scratch-room", "estimated")
    marker("apple_room_spawn", (mid(plan.DOOR_APPLE) + 0.1, plan.Y_S - 1.0, F), 20, "spawn", "apple-room", "estimated")
    marker("microsoft_room_spawn", (plan.X_HALL_E + 1.0, mid(plan.DOOR_MICROSOFT), F), 90, "spawn", "microsoft-room", "estimated")
    marker("google_room_spawn", (mid(plan.DOOR_GOOGLE) + 0.2, plan.Y_N + 0.62, F), 180, "spawn", "google-room", "estimated")
    marker("meta_room_spawn", (mid(plan.DOOR_META), plan.Y_NORTH + 1.0, F), 180, "spawn", "meta-room", "estimated")
    marker("room_07_spawn", (mid(plan.DOOR_DIRECTOR), plan.Y_NORTH + 1.0, F), 180, "spawn", "director-room", "estimated")
    marker("hr_room_spawn", (2.07, -4.95, F), 0, "spawn", "hr-room", "estimated: door only")
    marker("kitchen_spawn", (*plan.west(10.9, 0.72), F), -90, "spawn", "kitchen", "estimated")


def main():
    out = os.path.abspath(sys.argv[sys.argv.index("--") + 1])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.name = "SCN_AcademyMaster"
    sc.unit_settings.system, sc.unit_settings.scale_length, sc.unit_settings.length_unit = "METRIC", 1.0, "METERS"
    for c in COLLECTIONS:
        geo.collection(c)
    create_materials()
    create_architecture()
    sc["itla_doors"] = json.dumps(DOORS)  # read by export_glb.py
    create_furniture()
    create_lighting()
    create_cameras()
    markers()
    sc.render.engine = "CYCLES"
    sc.cycles.samples, sc.cycles.use_denoising = 160, True
    sc.cycles.max_bounces, sc.cycles.diffuse_bounces, sc.cycles.transparent_max_bounces = 10, 5, 24
    sc.cycles.sample_clamp_indirect = 6
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.look = "AgX - Medium High Contrast"
    sc.render.resolution_x, sc.render.resolution_y = 1920, 1080
    for m in list(bpy.data.materials):
        if m.users == 0:
            print("unused material removed:", m.name)
            bpy.data.materials.remove(m)
    bpy.data.orphans_purge(do_recursive=True)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=out, compress=True)
    bpy.ops.file.make_paths_relative()
    bpy.ops.wm.save_mainfile(compress=True)
    tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in sc.objects if o.type == "MESH")
    print(f"BUILD OK objects={len(sc.objects)} meshes={len(bpy.data.meshes)} triangles={tris} materials={len(bpy.data.materials)}")


main()
