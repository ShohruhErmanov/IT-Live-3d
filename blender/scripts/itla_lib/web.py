"""Scene preparation shared by export_glb.py and bake_lightmaps.py.

Both must work on exactly the same joined meshes, because the lightmap UVs are stored per face corner of these meshes.
"""
import hashlib

import bpy
import numpy as np

ZONES = ["exterior", "stairs", "hall", "study-room", "kitchen", "rooms-south", "rooms-east", "rooms-north", "back-rooms"]
LIGHT_UV = "UVLight"
# No lightmap: clear glass and pure metals have no diffuse light to store, leaves are smaller than a lightmap texel,
# and the luminaires glow by themselves.
UNBAKED = ("MAT_Glass_Clear", "MAT_Glass_FacadeTinted", "MAT_Light_Emissive", "MAT_Leaf_Green", "MAT_Leaf_Moss", "MAT_Metal_Chrome", "MAT_Metal_DarkTube", "MAT_Sign_Gold", "MAT_Brass")


def select(objs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]


def joined(zone):
    """One object per collection of the zone, transforms applied, source objects untouched."""
    groups = {}
    for o in bpy.data.objects:
        if o.type == "MESH" and o.get("itla_zone") == zone:
            groups.setdefault(o.users_collection[0].name, []).append(o)
    out = []
    pascal = "".join(p.capitalize() for p in zone.split("-"))
    for col, objs in sorted(groups.items()):
        copies = []
        for o in sorted(objs, key=lambda o: o.name):
            c = o.copy()
            c.data = o.data.copy()
            c.data.transform(o.matrix_world)
            c.matrix_world.identity()
            bpy.context.scene.collection.objects.link(c)
            copies.append(c)
        select(copies)
        if len(copies) > 1:
            bpy.ops.object.join()
        j = bpy.context.view_layer.objects.active
        j.name = j.data.name = f"GEO_{pascal}_{col[4:]}"
        for k in list(j.keys()):
            del j[k]
        j["itla_zone"], j["itla_lod"] = zone, 0
        j["itla_evidence"] = ",".join(sorted({o.get("itla_evidence", "estimated") for o in objs}))
        j["itla_parts"] = len(objs)
        out.append(j)
    return out


def fingerprint(me):
    """Identifies the geometry a set of lightmap UVs belongs to (rounded to 0.1 mm)."""
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get("co", co)
    li = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get("vertex_index", li)
    return hashlib.sha1(np.round(co * 1e4).astype(np.int32).tobytes() + li.tobytes()).hexdigest()


def add_light_uv(me, uv=None):
    layer = me.uv_layers.new(name=LIGHT_UV, do_init=False)
    layer.data.foreach_set("uv", np.zeros(len(me.loops) * 2, np.float32) if uv is None else uv.astype(np.float32).ravel())
    return layer
