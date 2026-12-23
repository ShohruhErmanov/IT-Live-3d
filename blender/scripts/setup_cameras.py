"""Presentation cameras plus cameras matched to the reference photos (used for side-by-side checks)."""
import math

import bpy
from mathutils import Vector

from itla_lib.geo import collection
from itla_lib.plan import *  # noqa: F403

E = F + 1.55


def at(turn, x, y, z):
    """Point given in the frame of a block (plan.east / plan.west)."""
    return (*turn(x, y), z)


# name: (position, target, focal mm on 36 mm sensor, exposure, folder)
VIEWS = {
    "exterior_front": ((-2.1, -24.5, 1.35), (-2.1, -9.0, 3.65), 30, 0.0, "exterior"),
    "exterior_perspective": ((-10.6, -20.5, 1.2), (-1.8, -8.6, 3.1), 27, 0.0, "exterior"),
    "entrance": ((-3.3, -14.6, 1.25), (-2.2, -7.9, 1.75), 28, 0.0, "exterior"),
    "stair_lower": ((-3.55, -7.65, 1.75), (-3.62, -3.2, 2.35), 19, 0.7, "interior"),
    "stair_upper": ((-3.25, -3.15, 3.55), (0.4, -3.35, 4.35), 20, 0.7, "interior"),
    "hall_reception": ((1.75, -1.15, E), (0.85, -5.9, F + 1.30), 20, 0.0, "interior"),
    "hall_scratch": ((1.0, -5.2, E), (1.75, 1.4, F + 1.30), 21, 0.0, "interior"),
    "corridor_main": (at(west, 9.6, 0.80, E), at(west, 0.5, 0.72, F + 1.25), 22, 0.0, "interior"),
    "corridor_kitchen_end": (at(west, 0.6, 0.72, E), at(west, 10.3, 0.72, F + 1.35), 24, 0.0, "interior"),
    "corridor_room7": (at(east, -1.3, 2.20, E), at(east, -9.3, 2.18, F + 1.20), 24, 0.0, "interior"),
    "study_room_wide": (at(east, -8.95, 3.25, F + 1.75), at(east, -4.8, 7.6, F + 1.0), 17, 0.0, "interior"),
    "study_room_reverse": (at(east, -3.35, 7.75, F + 1.75), at(east, -7.5, 3.6, F + 1.0), 17, 0.0, "interior"),
    "kitchen": (at(west, 10.62, 0.60, E + 0.05), at(west, 15.0, 0.80, F + 1.35), 20, 0.0, "interior"),
    "detail_study_table": (at(east, -8.25, 3.35, F + 1.35), at(east, -7.1, 5.3, F + 0.70), 32, 0.0, "interior"),
}
# matched cameras: solved by analyze_references.py in photo-local frames, transferred to plan coordinates; the photos taken
# in the EAST and WEST blocks are given in the frame of their block
#   (photo no, x, y, height above local floor z0, heading deg [0 = +Y, positive = left], pitch down deg, focal px, image w, h, z0)
MATCHED = {
    "ref01": (*west(3.57, 0.67), 1.28, 90 + 1.7, 9.4, 1374, 922, 2000, F),
    "ref03": (*east(-1.46, 2.06), 1.21, -90 + 2.9, 8.7, 1374, 922, 2000, F),
    "ref04": (*east(2.24, -2.76), 1.36, 180 + 19.6, 10.4, 1374, 922, 2000, F),
    "ref05": (*west(8.56, 0.53), 1.42, -90 - 0.2, 10.8, 1374, 922, 2000, F),
    "ref06": (2.46, -1.26, 1.30, 180 - 4.0, 12.5, 1374, 922, 2000, F),
    "ref09": (-1.84, -2.67, 0.80, 180 + 34.5, 11.4, 1100, 922, 2000, F),
    "ref12": (-2.70, -20.4, 1.35, 0.0, 1.4, 1374, 922, 2000, 0.0),
    "ref13": (-3.55, -7.62, 1.60, 0.7, 12.6, 860, 922, 2000, 0.0),
    "ref11": (-3.42, -3.15, 1.50 + 13 * RISER - 0.05, -90, 6.0, 900, 922, 2000, 0.0),
    "ref17": (*east(-8.45, 2.95), 1.44, 180 - 41.7, 4.1, 860, 2000, 922, F),
    "ref20": (*east(-3.55, 8.15), 1.44, 138.5 - 180, 5.0, 860, 2000, 922, F),
    "ref08": (*west(9.00, 0.43), 1.38, 180 - 84.9, 7.7, 1376, 922, 2000, F),
}


def add(name, loc, col="COL_Cameras"):
    d = bpy.data.cameras.new(name)
    d.clip_start, d.clip_end = 0.05, 300
    o = bpy.data.objects.new(name, d)
    o.location = loc
    o["itla_zone"] = "cameras"
    collection(col).objects.link(o)
    return o


def create_cameras():
    for n, (loc, tgt, mm, ev, folder) in VIEWS.items():
        o = add("CAM_" + n, loc)
        o.data.lens = mm
        o.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        o["itla_exposure"], o["itla_folder"] = ev, folder
    # overviews: a roofless perspective and a true plan cut 2 m above the academy floor
    o = add("CAM_overview_cutaway", (0.6, -23.0, 40.0))
    o.data.lens = 42
    o.rotation_euler = (Vector((0.6, -1.6, F)) - o.location).to_track_quat("-Z", "Y").to_euler()
    o["itla_folder"], o["itla_exposure"] = "interior", 0.1
    o["itla_hide"] = "GEO_Ceiling,GEO_Track,GEO_RoomLight,GEO_Facade,GEO_Context,GEO_Neighbours"
    o = add("CAM_overview_plan", (0.7, -0.4, F + 12.0))
    o.data.type, o.data.ortho_scale, o.data.clip_start = "ORTHO", 34.5, 10.0
    o["itla_folder"], o["itla_exposure"], o["itla_hide"] = "interior", 1.0, "GEO_Context"
    for n, (x, y, h, head, pitch, f, w, hh, z0) in MATCHED.items():
        o = add("CAM_match_" + n, (x, y, z0 + h))
        o.data.sensor_fit = "HORIZONTAL" if w > hh else "VERTICAL"
        if w > hh:
            o.data.sensor_width, o.data.lens = 36, f / w * 36
        else:
            o.data.sensor_height, o.data.lens = 36, f / hh * 36
        o.rotation_euler = (math.radians(90 - pitch), 0, math.radians(head))
        o["itla_res"] = [w, hh]
        if n == "ref08":
            o.data.clip_start = 1.62  # photo 08 was taken through the open door, the model keeps it closed
    bpy.context.scene.camera = bpy.data.objects["CAM_exterior_front"]
