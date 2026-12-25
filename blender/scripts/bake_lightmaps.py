"""Bakes direct and indirect light of the academy into one lightmap per module (Cycles, GPU when available).

Usage: blender -b <academy_master.blend> --python-exit-code 2 --python bake_lightmaps.py -- <exports-dir> [--samples N] [--divide N] [zones...]

Output:
  rooms/<zone>.lightmap.webp        irradiance / pi, divided by the module's scale, sRGB encoded
  lightmaps/<zone>.npz              UV layout with a geometry fingerprint per mesh, and the scale; read by export_glb.py
The master .blend is never saved.
"""
import os
import sys
import time

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
from itla_lib.web import LIGHT_UV, UNBAKED, ZONES, add_light_uv, fingerprint, joined, select  # noqa: E402

SIZE = {"exterior": 2048, "stairs": 1024, "hall": 2048, "study-room": 2048, "kitchen": 1024, "rooms-south": 2048, "rooms-east": 2048, "rooms-north": 2048, "back-rooms": 1024}
# Texel density relative to the rest of the module; the road is huge and evenly lit.
WEIGHT = {"MAT_Ground_Asphalt": 0.03, "MAT_Ground_Paver": 0.35, "MAT_Metal_Galvanised": 0.3, "MAT_Ground_CurbBrick": 0.3, "MAT_Facade_Graphite": 0.6}
PAD = 2  # empty texels around every chart
a = sys.argv[sys.argv.index("--") + 1:]


def opt(k, d):
    if k in a:
        i = a.index(k)
        v = int(a[i + 1])
        del a[i:i + 2]
        return v
    return d


samples, divide = opt("--samples", 256), opt("--divide", 1)
out = os.path.abspath(a.pop(0))
sc = bpy.context.scene


def use_gpu():
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("OPTIX", "CUDA", "HIP", "METAL", "ONEAPI"):
        try:
            prefs.compute_device_type = kind
        except TypeError:
            continue
        prefs.get_devices()
        if any(d.type == kind for d in prefs.devices):
            for d in prefs.devices:
                d.use = d.type == kind
            sc.cycles.device = "GPU"
            return kind
    return "CPU"


def material_of_loops(o):
    """Material name index per face corner."""
    me = o.data
    mi = np.empty(len(me.polygons), np.int32)
    me.polygons.foreach_get("material_index", mi)
    n = np.empty(len(me.polygons), np.int32)
    me.polygons.foreach_get("loop_total", n)
    return mi, np.repeat(mi, n)


def unwrap(objs, size):
    for o in objs:
        add_light_uv(o.data)
        o.data.uv_layers.active = o.data.uv_layers[LIGHT_UV]
        mi, _ = material_of_loops(o)
        skip = np.array([m.name in UNBAKED for m in o.data.materials])
        o.data.polygons.foreach_set("select", ~skip[mi])
    select(objs)
    ts = sc.tool_settings
    ts.mesh_select_mode = (False, False, True)
    ts.use_uv_select_sync = True
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.0, area_weight=0.0, correct_aspect=False, scale_to_bounds=False)
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode="OBJECT")
    for o in objs:
        uv = np.empty(len(o.data.loops) * 2, np.float32)
        layer = o.data.uv_layers[LIGHT_UV].data
        layer.foreach_get("uv", uv)
        w = np.array([WEIGHT.get(m.name, 1.0) for m in o.data.materials], np.float32)
        layer.foreach_set("uv", uv * np.repeat(w[material_of_loops(o)[1]], 2))
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.uv.pack_islands(udim_source="CLOSEST_UDIM", rotate=True, rotate_method="CARDINAL", scale=True, margin_method="FRACTION", margin=PAD / size, shape_method="AABB")
    bpy.ops.object.mode_set(mode="OBJECT")


def texel_size(objs, size):
    """Median edge length of a texel in metres."""
    v = []
    for o in objs:
        me = o.data
        uv = me.uv_layers[LIGHT_UV].data
        for p in list(me.polygons)[:: max(1, len(me.polygons) // 400)]:
            if o.data.materials[p.material_index].name in WEIGHT or p.area < 0.05:
                continue
            c = [uv[i].uv for i in p.loop_indices]
            s = abs(sum(c[i].x * c[i - 1].y - c[i - 1].x * c[i].y for i in range(len(c)))) / 2 * size * size
            if s:
                v.append((p.area / s) ** 0.5)
    return float(np.median(v))


def target(image, dummy):
    """Makes `image` the bake target of every material that gets a lightmap."""
    for m in bpy.data.materials:
        nt = m.node_tree
        n = nt.nodes.get("LightmapTarget") or nt.nodes.new("ShaderNodeTexImage")
        n.name, n.image = "LightmapTarget", dummy if m.name in UNBAKED else image
        nt.nodes.active = n


def bake(objs, size, kind, spp, dummy):
    img = bpy.data.images.new("bake_" + kind, size, size, alpha=True, float_buffer=True)
    img.generated_color = (0, 0, 0, 0)
    img.colorspace_settings.name = "Non-Color"
    target(img, dummy)
    sc.cycles.samples = spp
    for o in objs:
        select([o])
        extra = dict(pass_filter={"DIRECT", "INDIRECT"}) if kind == "DIFFUSE" else dict(normal_space="OBJECT") if kind == "NORMAL" else {}
        bpy.ops.object.bake(type=kind, margin=0, use_clear=False, target="IMAGE_TEXTURES", uv_layer=LIGHT_UV, **extra)
    px = np.empty(size * size * 4, np.float32)
    img.pixels.foreach_get(px)
    bpy.data.images.remove(img)
    return px.reshape(size, size, 4)


def grow(rgb, mask, steps):
    """Fills empty texels with the mean of their filled neighbours, ring by ring, so that filtering never reads black."""
    rgb, mask = rgb.copy(), mask.copy()
    for _ in range(steps):
        total, count = np.zeros_like(rgb), np.zeros(mask.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            m = np.roll(mask, (dy, dx), (0, 1))
            total += np.roll(rgb, (dy, dx), (0, 1)) * m[..., None]
            count += m
        new = ~mask & (count > 0)
        rgb[new] = total[new] / count[new][:, None]
        mask |= new
    rgb[~mask] = rgb[mask].mean(0) if mask.any() else 0
    return rgb


def float_image(name, rgb):
    size = rgb.shape[0]
    img = bpy.data.images.new(name, size, size, float_buffer=True)
    img.colorspace_settings.name = "Non-Color"
    img.pixels.foreach_set(np.dstack([rgb, np.ones(rgb.shape[:2], np.float32)]).astype(np.float32).ravel())
    img.update()
    return img


def denoise(light, normal, position, tmp):
    """OpenImageDenoise through the compositor; normal and position keep neighbouring charts apart."""
    size = light.shape[0]
    s = bpy.data.scenes.new("denoise")
    s.camera = bpy.data.objects.new("denoise_cam", bpy.data.cameras.new("denoise_cam"))
    s.collection.objects.link(s.camera)
    s.render.resolution_x = s.render.resolution_y = size
    s.render.resolution_percentage = 100
    s.render.image_settings.file_format, s.render.image_settings.color_depth = "OPEN_EXR", "32"
    s.view_settings.view_transform = "Raw"
    s.use_nodes = True
    nt = s.node_tree
    nt.nodes.clear()
    dn, comp = nt.nodes.new("CompositorNodeDenoise"), nt.nodes.new("CompositorNodeComposite")
    dn.prefilter, dn.use_hdr = "NONE", True
    images = []
    for socket, data in (("Image", light), ("Normal", normal), ("Albedo", position)):
        n = nt.nodes.new("CompositorNodeImage")
        n.image = float_image("dn_" + socket, data)
        images.append(n.image)
        nt.links.new(n.outputs["Image"], dn.inputs[socket])
    nt.links.new(dn.outputs[0], comp.inputs[0])
    s.render.filepath = tmp
    bpy.ops.render.render(write_still=True, scene=s.name)
    r = bpy.data.images.load(tmp)
    r.colorspace_settings.name = "Non-Color"
    px = np.empty(size * size * 4, np.float32)
    r.pixels.foreach_get(px)
    for i in [*images, r]:
        bpy.data.images.remove(i)
    bpy.data.scenes.remove(s)
    os.remove(tmp)
    return np.maximum(px.reshape(size, size, 4)[..., :3], 0)


def save(path, light, scale):
    x = np.clip(light / scale, 0, 1)
    enc = np.where(x <= 0.0031308, x * 12.92, 1.055 * np.power(np.maximum(x, 1e-9), 1 / 2.4) - 0.055)
    size = enc.shape[0]
    enc = np.clip(enc + (np.random.default_rng(1).random((size, size, 1)) - 0.5) / 255, 0, 1)  # hides banding on plain walls
    img = bpy.data.images.new("save", size, size, alpha=False)
    img.colorspace_settings.name = "Non-Color"
    img.pixels.foreach_set(np.dstack([enc, np.ones((size, size), np.float32)]).astype(np.float32).ravel())
    img.filepath_raw, img.file_format = path, "WEBP"
    img.save(quality=92)
    bpy.data.images.remove(img)


def main():
    print("device", use_gpu())
    for c in bpy.context.view_layer.layer_collection.children:
        c.exclude = c.hide_viewport = False
    sources = [o for o in bpy.data.objects if o.type == "MESH" and o.get("itla_zone") in ZONES]
    zones = {z: joined(z) for z in ZONES}
    for o in sources:
        bpy.data.objects.remove(o)
    for m in bpy.data.materials:  # surface relief is added by the normal map in the browser, not by the lightmap
        for n in m.node_tree.nodes:
            if n.type == "BSDF_PRINCIPLED":
                for l in list(n.inputs["Normal"].links):
                    m.node_tree.links.remove(l)
    dummy = bpy.data.images.new("dummy", 8, 8)
    sc.cycles.use_denoising = False
    sc.cycles.sample_clamp_indirect = 4
    sc.cycles.use_adaptive_sampling = False
    os.makedirs(os.path.join(out, "lightmaps"), exist_ok=True)
    for zone in [z for z in ZONES if not a or z in a]:
        objs, size, t = zones[zone], SIZE[zone] // divide, time.time()
        unwrap(objs, size)
        t1 = time.time()
        normal = bake(objs, size, "NORMAL", 1, dummy)
        position = bake(objs, size, "POSITION", 1, dummy)[..., :3]
        light = bake(objs, size, "DIFFUSE", samples, dummy)
        mask = light[..., 3] > 0
        if not mask.any():
            raise RuntimeError(f"nothing baked for {zone}")
        lo, hi = position[mask].min(0), position[mask].max(0)
        rgb = grow(light[..., :3], mask, 4)
        clean = denoise(rgb, normal[..., :3] * 2 - 1, np.where(mask[..., None], (position - lo) / np.maximum(hi - lo, 1e-6), 0), os.path.join(out, "lightmaps", f"_tmp_{zone}.exr"))
        clean = grow(clean, mask, 8)
        scale = float(np.percentile(clean[mask].max(1), 99.7))
        path = os.path.join(out, "rooms", zone + ".lightmap.webp")
        save(path, clean, scale)
        uvs = {}
        for o in objs:
            uv = np.empty(len(o.data.loops) * 2, np.float32)
            o.data.uv_layers[LIGHT_UV].data.foreach_get("uv", uv)
            uvs[o.name] = uv.reshape(-1, 2)
            uvs[o.name + "#id"] = np.array(fingerprint(o.data))
        np.savez_compressed(os.path.join(out, "lightmaps", zone + ".npz"), scale=np.array(scale), size=np.array(size), **uvs)
        print(f"BAKED {zone} {size}px, {mask.mean() * 100:.0f}% used, {texel_size(objs, size) * 100:.1f} cm/texel, scale {scale:.2f}, median {np.median(clean[mask]):.3f}, "
              f"{os.path.getsize(path) / 1e6:.2f} MB, unwrap {t1 - t:.0f}s, bake {time.time() - t1:.0f}s", flush=True)


main()
