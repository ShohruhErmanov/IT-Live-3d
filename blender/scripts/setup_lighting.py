"""Linear track luminaires (visible in photos 01, 05, 17, 20), room lights and a daylight sky."""
import math

import bpy

from itla_lib.geo import Mesh, collection, turn, turned
from itla_lib.plan import *  # noqa: F403

LUM = 0.60


def luminaire(m, x, y, along="x", z=None):
    z = z or F + CEIL_H - 0.18
    a, b = (LUM / 2, 0.022) if along == "x" else (0.022, LUM / 2)
    m.box((x - a, y - b, z), (x + a, y + b, z + 0.05), "MAT_Light_Emissive")
    m.box((x - a - 0.004, y - b - 0.004, z + 0.008), (x + a + 0.004, y + b + 0.004, z + 0.07), "MAT_Metal_BlackSteel", "b")
    m.box((x - 0.012, y - 0.012, z + 0.07), (x + 0.012, y + 0.012, z + 0.12), "MAT_Metal_BlackSteel")


def area(name, x, y, power, along, z, size=(LUM, 0.06), col="COL_Lighting"):
    d = bpy.data.lights.new(name, "AREA")
    d.shape, d.size, d.size_y, d.energy = "RECTANGLE", size[0], size[1], power
    d.color = (1.0, 0.965, 0.92)
    d.spread = math.radians(170)
    o = bpy.data.objects.new(name, d)
    o.location, rot = turn((x, y, z), 0 if along == "x" else 90)
    o.rotation_euler.z = math.radians(rot)
    o["itla_zone"] = "lighting"
    collection(col).objects.link(o)
    return o


def track(zone, name, axis, c, a, b, lights, power=34):
    """Black ceiling track along one axis with luminaires at the given positions."""
    m = Mesh()
    z = F + CEIL_H - 0.065
    p = (lambda s, w: (s, c + w)) if axis == "x" else (lambda s, w: (c + w, s))
    m.box((*p(a, -0.016), z), (*p(b, 0.016), z + 0.03), "MAT_Metal_BlackSteel")
    for s in lights:
        x, y = p(s, 0)
        luminaire(m, x, y, axis)
        area(f"LGT_{name}_{s:.1f}", x, y, power, axis, F + CEIL_H - 0.19)
    m.obj(f"GEO_Track_{name}", "COL_Lighting", zone)


def create_lighting():
    with turned(WEST):
        track("hall", "Corridor", "x", 0.78, 0.4, 10.0, (1.5, 3.4, 5.4, 7.4, 9.3))
        track("kitchen", "Kitchen", "x", 0.79, 10.7, 13.7, (11.9, 13.45), 34)
    track("hall", "HallNorth", "y", 1.5, 1.7, 4.1, (2.9,))
    track("hall", "Hall", "y", 1.5, -5.4, -0.2, (-4.9, -3.4, -1.9, -0.6))
    track("hall", "StairLanding", "x", -4.75, -4.0, 1.0, (-3.4, -1.5, 0.2), 30)
    x0, y0 = STUDY["x0"], STUDY["y0"]
    with turned(EAST):
        track("hall", "Corridor7", "x", 2.19, -9.1, -0.4, (-8.2, -6.0, -3.6, -1.4), 24)
        track("study-room", "Study_W", "y", x0 + 1.55, y0 + 0.4, y0 + 4.8, (y0 + 0.95, y0 + 2.6, y0 + 4.2), 44)
        track("study-room", "Study_E", "y", x0 + 4.35, y0 + 0.4, y0 + 4.8, (y0 + 0.95, y0 + 2.6, y0 + 4.2), 44)
    # behind-the-glass rooms: the photos show working ceiling lights, positions are provisional
    for i, (x, y, a, power) in enumerate((
        (5.6, 0.3, "x", 48), (10.2, 0.3, "x", 48),  # Scratch room, room 7
        (3.8, -4.4, "y", 20), (4.0, -7.4, "y", 20),  # small room beside the hall
        (-1.9, -1.1, "x", 26), (-4.4, -1.1, "x", 26),  # Claude room
        (-2.1, 3.1, "x", 20), (-2.1, 5.5, "x", 20), (-5.8, 3.4, "x", 20),  # rooms opposite
        (-2.4, -7.3, "x", 48), (-0.3, -7.3, "x", 48), (2.0, -7.2, "y", 48),  # reception, HR
    )):
        m = Mesh()
        luminaire(m, x, y, a)
        m.obj(f"GEO_RoomLight_{i + 1:02d}", "COL_Lighting", "back-rooms", "unseen")
        area(f"LGT_Room_{i + 1:02d}", x, y, power, a, F + CEIL_H - 0.19)
    area("LGT_Vestibule", -2.0, -7.1, 14, "x", 3.35, (0.5, 0.1))
    area("LGT_StairFill", -2.1, -3.2, 55, "x", F + CEIL_H - 0.1, (3.2, 0.9))

    w = bpy.data.worlds.new("WLD_Daylight")
    bpy.context.scene.world = w
    w.use_nodes = True
    nt = w.node_tree
    bg = nt.nodes["Background"]
    sky = nt.nodes.new("ShaderNodeTexSky")
    sky.sky_type = "NISHITA"
    sky.sun_disc = False
    sky.sun_elevation, sky.sun_rotation = math.radians(30), math.radians(150)
    sky.air_density, sky.dust_density = 1.1, 1.4
    # broken winter cloud cover, as reflected in the facade on photos 12 and 15
    N = nt.nodes.new
    tc, mp, ns, rp, mx = N("ShaderNodeTexCoord"), N("ShaderNodeMapping"), N("ShaderNodeTexNoise"), N("ShaderNodeValToRGB"), N("ShaderNodeMix")
    mp.inputs["Scale"].default_value = (1.3, 1.3, 4.0)
    ns.inputs["Scale"].default_value, ns.inputs["Detail"].default_value, ns.inputs["Roughness"].default_value = 1.6, 8, 0.62
    rp.color_ramp.elements[0].position, rp.color_ramp.elements[1].position = 0.50, 0.78
    mx.data_type = "RGBA"
    mx.inputs["B"].default_value = (2.2, 2.3, 2.5, 1)
    nt.links.new(tc.outputs["Generated"], mp.inputs[0])
    nt.links.new(mp.outputs[0], ns.inputs["Vector"])
    nt.links.new(ns.outputs[0], rp.inputs[0])
    nt.links.new(rp.outputs[0], mx.inputs["Factor"])
    nt.links.new(sky.outputs[0], mx.inputs["A"])
    nt.links.new(mx.outputs["Result"], bg.inputs[0])
    bg.inputs[1].default_value = 0.22
    s = bpy.data.lights.new("LGT_Sun", "SUN")
    s.energy, s.angle, s.color = 6.0, math.radians(0.6), (1.0, 0.95, 0.86)
    o = bpy.data.objects.new("LGT_Sun", s)
    o.rotation_euler = (math.radians(56), 0, math.radians(28))  # low winter sun on the street facade (photo 12)
    o["itla_zone"] = "lighting"
    collection("COL_Lighting").objects.link(o)
