"""Exports the academy as web-ready GLB modules. The master .blend is opened read-only and never saved.

Usage: blender -b <academy_master.blend> --python-exit-code 2 --python export_glb.py -- <exports-dir>

Output (all modules share the academy coordinate system, so they line up without offsets):
  rooms/<zone>.glb       one module per zone, meshes joined per collection (one primitive per material); the second UV set
                         and the extra `itla_light_scale` belong to rooms/<zone>.lightmap.webp from bake_lightmaps.py
  academy/academy.glb    everything in one file, for previews and measuring
  doors.json             glass door leaves of the hall: box, hinge and turn, read by optimize-web-assets.mjs and the app
  assets/<asset>.glb     single furniture pieces with their origin on the floor
"""
import json
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
from itla_lib.web import LIGHT_UV, ZONES, add_light_uv, fingerprint, joined, select  # noqa: E402

ANCHOR_MODULE = {"exterior": "exterior", "study-room": "study-room", "kitchen": "kitchen", "claude-room": "rooms-south", "apple-room": "rooms-south", "scratch-room": "rooms-east",
                 "microsoft-room": "rooms-east", "google-room": "rooms-north", "meta-room": "rooms-north", "director-room": "rooms-north"}  # every other anchor stands in the hall
ASSETS = {
    "chair-cantilever-black": "GEO_Chair_01", "chair-plastic-red": "GEO_Chair_07", "chair-plastic-yellow": "GEO_Chair_24", "chair-plastic-black": "GEO_Chair_12",
    "table-white": "GEO_Table_West_1a", "laptop": "GEO_Laptop_A", "shelf-books": "GEO_Shelf_Books", "plant-entrance": "GEO_Plant_Entrance_1", "plant-hall": "GEO_Plant_Hall",
    "water-cooler": "GEO_WaterCooler", "pylon-itlive": "GEO_Pylon", "sign-itlive": "GEO_Facade_Sign_iTlive",
}
SETTINGS = dict(export_format="GLB", use_selection=True, export_yup=True, export_apply=True, export_extras=True, export_cameras=False, export_lights=False, export_texcoords=True,
                export_normals=True, export_tangents=False, export_materials="EXPORT", export_image_format="AUTO", export_draco_mesh_compression_enable=False, export_animations=False,
                export_skins=False, export_morph=False)


def web_glass():
    """Replaces the Cycles glass node sets by plain alpha blended Principled shaders (see setup_materials.glass)."""
    for m in bpy.data.materials:
        if "itla_web_alpha" not in m:
            continue
        nt = m.node_tree
        nt.nodes.clear()
        out, b = nt.nodes.new("ShaderNodeOutputMaterial"), nt.nodes.new("ShaderNodeBsdfPrincipled")
        b.inputs["Base Color"].default_value = (*m["itla_web_color"], 1)
        b.inputs["Roughness"].default_value = m["itla_web_rough"]
        b.inputs["Alpha"].default_value = m["itla_web_alpha"]
        nt.links.new(b.outputs[0], out.inputs[0])
        m.surface_render_method = "BLENDED"
        for k in ("itla_web_alpha", "itla_web_rough", "itla_web_color"):
            del m[k]


def cutout_signs():
    """Rounded sign plates become alpha-tested: no transparency sorting against the glass right behind them."""
    for m in bpy.data.materials:
        b = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None) if m.use_nodes else None
        if b and b.inputs["Alpha"].is_linked:
            l = b.inputs["Alpha"].links[0]
            src = l.from_socket
            g = m.node_tree.nodes.new("ShaderNodeMath")
            g.operation, g.inputs[1].default_value = "GREATER_THAN", 0.5
            m.node_tree.links.new(src, g.inputs[0])
            m.node_tree.links.new(g.outputs[0], b.inputs["Alpha"])


def add_lightmap_layout(out, zone, objs):
    """Second UV set and intensity from the last bake; refuses a bake that was made for other geometry."""
    path = os.path.join(out, "lightmaps", zone + ".npz")
    hint = "run: pnpm academy:3d bake"
    if not os.path.exists(path):
        raise RuntimeError(f"no lightmap for {zone}; {hint}")
    data = np.load(path)
    for o in objs:
        if o.name not in data or str(data[o.name + "#id"]) != fingerprint(o.data):
            raise RuntimeError(f"the lightmap of {o.name} belongs to older geometry; {hint}")
        add_light_uv(o.data, data[o.name])
        o["itla_light_scale"] = float(data["scale"])


def export(path, objs):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    select(objs)
    r = bpy.ops.export_scene.gltf(filepath=path, **SETTINGS)
    if r != {"FINISHED"} or not os.path.getsize(path):
        raise RuntimeError(f"export failed: {path}")
    tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objs if o.type == "MESH")
    print(f"EXPORTED {os.path.basename(path)} {os.path.getsize(path) / 1e6:.2f} MB, {tris} triangles")
    return dict(file=os.path.basename(path), bytes=os.path.getsize(path), triangles=tris, objects=[o.name for o in objs])


def main():
    out = os.path.abspath(sys.argv[sys.argv.index("--") + 1])
    for c in bpy.context.view_layer.layer_collection.children:
        c.exclude = c.hide_viewport = False
    web_glass()
    cutout_signs()
    anchors = [o for o in bpy.data.objects if o.type == "EMPTY" and o.get("itla_zone") == "markers"]
    summary, everything = [], []
    for zone in ZONES:
        objs = joined(zone)
        add_lightmap_layout(out, zone, objs)
        mine = [a for a in anchors if ANCHOR_MODULE.get(a["itla_room"], "hall") == zone]
        everything += objs
        summary.append(export(os.path.join(out, "rooms", zone + ".glb"), objs + mine))
    for o in everything:  # the combined file is for previews and carries no lightmaps
        o.data.uv_layers.remove(o.data.uv_layers[LIGHT_UV])
        del o["itla_light_scale"]
    summary.append(export(os.path.join(out, "academy", "academy.glb"), everything + anchors))
    for name, src in ASSETS.items():
        o = bpy.data.objects[src]
        c = o.copy()
        c.data = o.data.copy()
        c.name = c.data.name = "GEO_" + "".join(p.capitalize() for p in name.split("-"))
        c.matrix_world.identity()
        if src == "GEO_Facade_Sign_iTlive":  # modelled in place: move its lower back corner to the origin
            lo = [min(v.co[i] for v in c.data.vertices) for i in range(3)]
            for v in c.data.vertices:
                v.co = [v.co[i] - lo[i] for i in range(3)]
        bpy.context.scene.collection.objects.link(c)
        summary.append(export(os.path.join(out, "assets", name + ".glb"), [c]))
        bpy.data.objects.remove(c)
    with open(os.path.join(out, "doors.json"), "w", encoding="utf8", newline="\n") as f:
        json.dump(json.loads(bpy.context.scene["itla_doors"]), f, indent=2)
        f.write("\n")
    with open(os.path.join(out, "academy-manifest.json"), "w", encoding="utf8", newline="\n") as f:
        json.dump(dict(units="metres", upAxis="Y (glTF)", coordinateNote="glTF (x, y, z) = Blender (x, z, -y); all rooms/* share one origin", modules=summary), f, indent=2)
        f.write("\n")


main()
