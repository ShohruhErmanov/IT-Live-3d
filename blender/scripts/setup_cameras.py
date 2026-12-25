"""Presentation cameras plus cameras matched to the reference photos (used for side-by-side checks)."""
import math

import bpy
from mathutils import Matrix, Vector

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
    "hall_reception": ((2.05, -1.35, E), (1.05, -5.9, F + 1.25), 20, 0.0, "interior"),
    "lobby": ((1.75, -5.55, E), (2.35, -0.7, F + 1.15), 20, 0.0, "interior"),
    "corridor_main": ((1.55, -1.50, E), (9.0, -1.55, F + 1.25), 22, 0.0, "interior"),
    "corridor_kitchen_end": ((11.6, -1.35, E), (2.0, -1.50, F + 1.30), 26, 0.0, "interior"),
    "hall_values": ((11.9, -1.7, E), (9.2, 5.9, F + 1.15), 18, 0.0, "interior"),
    "hall_doors": ((9.5, 4.9, E), (12.6, 0.2, F + 1.20), 18, 0.0, "interior"),
    "corridor_narrow": ((12.0, 5.78, E), (19.4, 5.74, F + 1.10), 22, 0.0, "interior"),
    "claude_room": ((6.95, -2.75, E + 0.1), (4.4, -7.6, F + 0.75), 17, 0.0, "interior"),
    "apple_room": ((8.30, -2.75, E + 0.1), (11.2, -7.6, F + 0.75), 17, 0.0, "interior"),
    "scratch_room": ((12.80, 0.95, E + 0.1), (18.2, -1.35, F + 0.85), 17, 0.0, "interior"),
    "microsoft_room": ((12.75, 1.95, E + 0.1), (18.3, 3.75, F + 0.95), 17, 0.0, "interior"),
    "google_room": ((5.30, -0.35, E + 0.15), (6.9, 5.0, F + 1.05), 17, 0.0, "interior"),
    "meta_room": ((11.20, 6.75, E + 0.1), (8.9, 11.8, F + 0.90), 17, 0.0, "interior"),
    "director_room": ((16.30, 6.75, E + 0.1), (17.9, 11.6, F + 0.85), 18, 0.0, "interior"),
    "study_room_wide": (at(east, -8.95, 3.25, F + 1.75), at(east, -4.8, 7.6, F + 1.0), 17, 0.0, "interior"),
    "study_room_reverse": (at(east, -3.35, 7.75, F + 1.75), at(east, -7.5, 3.6, F + 1.0), 17, 0.0, "interior"),
    "kitchen": (at(west, 10.62, 0.60, E + 0.05), at(west, 15.0, 0.80, F + 1.35), 20, 0.0, "interior"),
    "detail_study_table": (at(east, -8.25, 3.35, F + 1.35), at(east, -7.1, 5.3, F + 0.70), 32, 0.0, "interior"),
}
# matched cameras: solved by analyze_references.py (ref..) and analyze_video.py (v..) and transferred to plan coordinates; the photos
# of the co-working space and of the kitchen are given in the frame of their room
#   (x, y, height above local floor z0, heading deg [0 = +Y, positive = left], pitch down deg, focal px, image w, h, z0[, roll deg])
MATCHED = {
    "ref01": (*west(3.57, 0.67), 1.28, 90 + 1.7, 9.4, 1374, 922, 2000, F),
    "ref03": (11.85, 5.96, 1.21, -90 + 2.9, 8.7, 1374, 922, 2000, F),
    "ref05": (*west(8.56, 0.53), 1.42, -90 - 0.2, 10.8, 1374, 922, 2000, F),
    "ref06": (2.46, -1.26, 1.30, 180 - 4.0, 12.5, 1374, 922, 2000, F),
    "ref09": (-1.84, -2.67, 0.80, 180 + 34.5, 11.4, 1100, 922, 2000, F),
    "ref12": (-2.70, -20.4, 1.35, 0.0, 1.4, 1374, 922, 2000, 0.0),
    "ref13": (-3.55, -7.62, 1.60, 0.7, 12.6, 860, 922, 2000, 0.0),
    "ref11": (-3.42, -3.15, 1.50 + 13 * RISER - 0.05, -90, 6.0, 900, 922, 2000, 0.0),
    "ref17": (*east(-8.45, 2.95), 1.44, 180 - 41.7, 4.1, 860, 2000, 922, F),
    "ref20": (*east(-3.55, 8.15), 1.44, 138.5 - 180, 5.0, 860, 2000, 922, F),
    "ref08": (*west(9.00, 0.43), 1.38, 180 - 84.9, 7.7, 1376, 922, 2000, F),
    "v08_000.5": (1.97, -5.47, 1.29, -1.7, 25.5, 855, 720, 1280, F, 6.4),
    "v08_018": (4.21, -1.31, 1.51, -106.6, 1.8, 855, 720, 1280, F, 3.3),
    "v10_061": (11.00, -0.54, 1.39, 91.3, 9.3, 855, 720, 1280, F, 1.2),
    "v10_066": (11.40, -0.22, 1.38, 4.7, 20.3, 855, 720, 1280, F, 3.0),
    "v01_022": (11.02, -1.08, 1.33, 11.7, 14.7, 855, 720, 1280, F, -0.7),
    "v01_003": (11.30, 0.28, 1.39, 192.8, 14.4, 855, 720, 1280, F, -0.7),
    "v05_071": (14.59, -3.10, 1.32, 90.2, 4.5, 855, 720, 1280, F, 1.4),
    "v09_002": (11.43, 2.06, 1.26, -77.0, 15.5, 855, 720, 1280, F, 0.8),
    "v04_010": (16.27, 5.78, 1.35, -14.9, 17.1, 855, 720, 1280, F, -0.3),
    "v06_003": (11.23, 5.56, 1.24, 25.5, 21.2, 855, 720, 1280, F, -1.4),
    "v08_038": (3.63, -2.58, 1.35, 179.0, 21.4, 855, 720, 1280, F, 1.9),
    "v07_004": (8.67, -1.88, 1.32, 169.5, 18.8, 855, 720, 1280, F, 5.5),
}
# frames taken through an open doorway: the leaves of the model are part of the glazing and stay closed, so the camera starts behind them
THROUGH_DOOR = {"ref08": 1.62, "v09_002": 1.15, "v04_010": 0.75, "v06_003": 0.95, "v07_004": 0.60}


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
    o = add("CAM_overview_cutaway", (6.2, -26.0, 44.0))
    o.data.lens = 42
    o.rotation_euler = (Vector((6.2, 1.2, F)) - o.location).to_track_quat("-Z", "Y").to_euler()
    o["itla_folder"], o["itla_exposure"] = "interior", 0.1
    o["itla_hide"] = "GEO_Ceiling,GEO_Track,GEO_RoomLight,GEO_Facade,GEO_Context,GEO_Neighbours"
    o = add("CAM_overview_plan", (7.6, 1.2, F + 12.0))
    o.data.type, o.data.ortho_scale, o.data.clip_start = "ORTHO", 42.0, 10.0
    o["itla_folder"], o["itla_exposure"], o["itla_hide"] = "interior", 1.0, "GEO_Context"
    for n, (x, y, h, head, pitch, f, w, hh, z0, *roll) in MATCHED.items():
        o = add("CAM_match_" + n, (x, y, z0 + h))
        o.data.sensor_fit = "HORIZONTAL" if w > hh else "VERTICAL"
        if w > hh:
            o.data.sensor_width, o.data.lens = 36, f / w * 36
        else:
            o.data.sensor_height, o.data.lens = 36, f / hh * 36
        turn = Matrix.Rotation(math.radians(head), 3, "Z") @ Matrix.Rotation(math.radians(90 - pitch), 3, "X") @ Matrix.Rotation(math.radians(roll[0] if roll else 0), 3, "Z")
        o.rotation_euler = turn.to_euler()
        o["itla_res"] = [w, hh]
        o.data.clip_start = THROUGH_DOOR.get(n, 0.05)
    bpy.context.scene.camera = bpy.data.objects["CAM_exterior_front"]
