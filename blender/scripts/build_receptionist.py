"""Builds the virtual receptionist: a fictional woman made from MakeHuman assets (CC0), with rig, face shapes and clips.

Needs the MPFB add-on and the asset packs, which are not part of the repository (docs/BLENDER_CHARACTER_PIPELINE.md):

  blender -b --factory-startup -P blender/scripts/build_receptionist.py -- <asset dir> blender/exports/characters [preview dir]

Writes receptionist_desktop.glb and receptionist_mobile.glb. `pnpm academy:character` makes the web files from them.
With a preview directory it also renders one picture per clip.
"""

import sys
from pathlib import Path

import addon_utils
import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from receptionist_motion import CLIPS, Body  # noqa: E402

ASSETS, OUT, *REST = [Path(p) for p in sys.argv[sys.argv.index("--") + 1 :]]
PREVIEW = REST[0] if REST else None
OUT.mkdir(parents=True, exist_ok=True)

bpy.ops.wm.read_homefile(use_empty=True, use_factory_startup=True)
addon_utils.enable("bl_ext.user_default.mpfb", default_set=True)
from bl_ext.user_default.mpfb.services.faceservice import FaceService  # noqa: E402
from bl_ext.user_default.mpfb.services.humanservice import HumanService  # noqa: E402
from bl_ext.user_default.mpfb.services.locationservice import LocationService  # noqa: E402
from bl_ext.user_default.mpfb.services.targetservice import TargetService  # noqa: E402

SYSTEM = ASSETS / "system_assets/x"
# The add-on looks here when it carries the face shapes over to teeth, lashes and brows.
bpy.context.preferences.addons["bl_ext.user_default.mpfb"].preferences.mpfb_second_root = str(SYSTEM)
LocationService.update_second_root()
SUIT = ASSETS / "suits01/x/clothes/toigo_female_suit_2"
SKIN = ASSETS / "skins01/x/skins/onlytheghosts_young_eurasian_female/young_eurasian_female_diffuse.png"

FACE_UNITS = [
    "jawOpen", "eyeBlinkLeft", "eyeBlinkRight", "browInnerUp", "browDownLeft", "browDownRight",
    "mouthSmileLeft", "mouthSmileRight",
]
VISEMES = ["aa", "E", "I", "O", "U", "PP", "FF", "SS"]
MORPHS = FACE_UNITS + [f"viseme_{v}" for v in VISEMES]

scene = bpy.context.scene
scene.render.fps = 30


# ---- Body and clothes ------------------------------------------------------------------------------------------------

def make_body():
    """Proportions of a woman in her late twenties. No photo of a real person was used."""
    body = HumanService.create_human(
        macro_detail_dict=dict(
            gender=0.0, age=0.5, muscle=0.45, weight=0.42, proportions=0.75, height=0.57, cupsize=0.4, firmness=0.6,
            race=dict(asian=0.42, caucasian=0.58, african=0.0),
        )
    )
    details = {
        "head/head-oval": 0.5, "nose/nose-scale-horiz-decr": 0.25, "chin/chin-width-decr": 0.25,
        "eyes/l-eye-scale-incr": 0.3, "eyes/r-eye-scale-incr": 0.3,
        "eyes/l-eye-corner2-up": 0.2, "eyes/r-eye-corner2-up": 0.2,
        "cheek/l-cheek-bones-incr": 0.2, "cheek/r-cheek-bones-incr": 0.2,
        "mouth/mouth-angles-up": 0.35,
    }
    targets = Path(sys.modules[HumanService.__module__].__file__).parent.parent / "data/targets"
    for name, weight in details.items():
        TargetService.load_target(body, str(targets / f"{name}.target.gz"), weight=weight)
    # A friendly face at rest.
    for unit, weight in {
        "mouthSmileLeft": 0.26, "mouthSmileRight": 0.26, "browInnerUp": 0.2,
        "cheekSquintLeft": 0.25, "cheekSquintRight": 0.25,
    }.items():
        TargetService.load_target(body, str(ASSETS / f"faceunits01/x/targets/faceunits/{unit}.target"), weight=weight)
    TargetService.bake_targets(body)
    return body


def add(path, body, kind):
    return HumanService.add_mhclo_asset(str(path), body, asset_type=kind, subdiv_levels=0, material_type="NONE")


body = make_body()
rig = HumanService.add_builtin_rig(body, "game_engine")
suit = add(SUIT / "toigo_female_suit_2.mhclo", body, "Clothes")
shoes = add(SYSTEM / "clothes/shoes03/shoes03.mhclo", body, "Clothes")
hair = add(SYSTEM / "hair/long01/long01.mhclo", body, "Hair")
eyes = add(SYSTEM / "eyes/low-poly/low-poly.mhclo", body, "Eyes")
teeth = add(SYSTEM / "teeth/teeth_base/teeth_base.mhclo", body, "Teeth")
tongue = add(SYSTEM / "tongue/tongue01/tongue01.mhclo", body, "Tongue")
lashes = add(SYSTEM / "eyelashes/eyelashes01/eyelashes01.mhclo", body, "Eyelashes")
brows = add(SYSTEM / "eyebrows/eyebrow001/eyebrow001.mhclo", body, "Eyebrows")

for unit in FACE_UNITS:
    TargetService.load_target(body, str(ASSETS / f"faceunits01/x/targets/faceunits/{unit}.target"), weight=0, name=unit)
for viseme in VISEMES:
    path = ASSETS / f"visemes02/x/targets/visemes/viseme_{viseme}.target"
    TargetService.load_target(body, str(path), weight=0, name=f"viseme_{viseme}")
FaceService.interpolate_targets(body)


def select(*objects):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]


def narrow(obj, factor, back):
    """Teeth that are as wide as the open mouth would show through its corners."""
    for keys in obj.data.shape_keys.key_blocks:
        center = sum((p.co for p in keys.data), Vector()) / len(keys.data)
        for point in keys.data:
            point.co.x = center.x + (point.co.x - center.x) * factor
            point.co.y += back


narrow(teeth, 0.86, 0.004)
narrow(tongue, 0.86, 0.004)


def keep_vertices(obj, keep):
    """Deletes every other vertex; shape keys and weights of the rest stay."""
    select(obj)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_mode(type="VERT")
    bpy.ops.mesh.select_all(action="DESELECT")
    bpy.ops.object.mode_set(mode="OBJECT")
    for vertex in obj.data.vertices:
        vertex.select = not keep(vertex)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.delete(type="VERT")
    bpy.ops.object.mode_set(mode="OBJECT")


def group_weights(obj, names):
    indices = {obj.vertex_groups[n].index for n in names if n in obj.vertex_groups}
    return [sum(g.weight for g in v.groups if g.group in indices) for v in obj.data.vertices]


# What the clothes cover is removed: it would cost triangles and could shine through in motion.
covered = group_weights(body, [g.name for g in body.vertex_groups if g.name.startswith("Delete.")])
visible = group_weights(body, ["body"])
neck_z = (rig.matrix_world @ rig.data.bones["neck_01"].head_local).z
keep_vertices(body, lambda v: visible[v.index] > 0.5 and covered[v.index] < 0.5)
for modifier in list(body.modifiers):
    if modifier.type == "MASK":
        body.modifiers.remove(modifier)

HAND_BONES = [g.name for g in body.vertex_groups if g.name.startswith(("hand_", "thumb_", "index_", "middle_", "ring_", "pinky_", "lowerarm_"))]
hands = body.copy()
hands.data = body.data.copy()
scene.collection.objects.link(hands)
in_hand = group_weights(hands, HAND_BONES)
keep_vertices(hands, lambda v: in_hand[v.index] > 0.5)
hands.shape_key_clear()
keep_vertices(body, lambda v: v.co.z > neck_z - 0.09 and in_hand[v.index] <= 0.5 and abs(v.co.x) < 0.16)

# The tie of the suit does not belong to this figure: its faces lie in a corner of the texture that only it uses.
uv = suit.data.uv_layers.active.data
tie = {
    v
    for p in suit.data.polygons
    if all(uv[i].uv.x > 0.845 and uv[i].uv.y > 0.735 for i in p.loop_indices)
    for v in p.vertices
}
keep_vertices(suit, lambda v: v.index not in tie)


# ---- Textures --------------------------------------------------------------------------------------------------------

def pixels(path):
    image = bpy.data.images.load(str(path))
    data = np.empty(len(image.pixels), dtype=np.float32)
    image.pixels.foreach_get(data)
    return data.reshape(image.size[1], image.size[0], -1)


def image_from(name, data, color=True):
    height, width, _ = data.shape
    image = bpy.data.images.new(name, width, height, alpha=True, float_buffer=False)
    image.colorspace_settings.name = "sRGB" if color else "Non-Color"
    if data.shape[2] == 3:
        data = np.dstack([data, np.ones((height, width), np.float32)])
    image.pixels.foreach_set(data.astype(np.float32).ravel())
    image.update()
    return image


def navy_suit():
    """The cloth is one hue on the texture; its weave is kept as brightness. Shirt and buttons keep their colour."""
    data = pixels(SUIT / "Fsuit2.png")
    r, g, b = data[..., 0], data[..., 1], data[..., 2]
    cloth = np.clip(((r + b) / 2 - g) / 0.25, 0, 1)[..., None]
    light = ((r + b) / 2)[..., None]
    light = np.clip(light / np.median(light[cloth[..., 0] > 0.9]), 0, 1.6)
    navy = np.array([0.085, 0.115, 0.2], np.float32) * light
    data[..., :3] = data[..., :3] * (1 - cloth) + navy * cloth
    height, width = r.shape
    # The pocket square loses its flower pattern.
    square = np.s_[int(height * 0.52) : int(height * 0.57), int(width * 0.82) : int(width * 0.9)]
    data[square][..., :3] = [0.93, 0.94, 0.95]
    data[..., 3] = 1
    return image_from("suit", data)


def black_hair(path, tint):
    data = pixels(path)
    light = data[..., :3].mean(axis=2, keepdims=True)
    middle = np.median(light[data[..., 3] > 0.5])
    # Darker as a whole, but with clearer strands than the brown original.
    data[..., :3] = np.clip((middle + (light - middle) * 1.7) * tint, 0.012, 1)
    return image_from(path.stem, data)


def brown_eyes():
    """The iris of the original is red; its pattern stays, the colour becomes a natural dark brown."""
    path = SYSTEM / "eyes/materials/brown_eye.png"
    data = pixels(path)
    r, g = data[..., 0], data[..., 1]
    iris = np.clip((r - g * 1.35) / 0.08, 0, 1)[..., None] * (g[..., None] < 0.45)
    light = data[..., :3].max(axis=2, keepdims=True)
    data[..., :3] = data[..., :3] * (1 - iris) + np.clip(light * [0.78, 0.5, 0.3], 0, 1) * iris
    return image_from(path.stem, data)


def tinted(path, tint):
    data = pixels(path)
    data[..., :3] *= np.array(tint, np.float32)
    return image_from(path.stem, data)


def plain(path):
    data = pixels(path)
    return image_from(path.stem, data)


SKIN_TONE = [0.95, 0.88, 0.84]

#: object → (colour image, normal image, cell of the shared texture as x, y, width, height; origin bottom left)
SKIN_CELLS = {
    body: (tinted(SKIN, SKIN_TONE), None, (0.0, 0.0, 0.74, 1.0)),
    hands: (tinted(SKIN, SKIN_TONE), None, (0.745, 0.5, 0.255, 0.5)),
    eyes: (brown_eyes(), None, (0.745, 0.245, 0.25, 0.25)),
    teeth: (tinted(SYSTEM / "teeth/teeth_base/teeth.png", [0.98, 0.94, 0.86]), None, (0.745, 0.12, 0.25, 0.12)),
    tongue: (plain(SYSTEM / "tongue/tongue01/tongue01_diffuse.png"), None, (0.745, 0.0, 0.25, 0.115)),
}
SUIT_CELLS = {
    suit: (navy_suit(), SUIT / "Fsuit2-norm.png", (0.0, 0.0, 0.8, 1.0)),
    shoes: (plain(SYSTEM / "clothes/shoes03/shoes03_diffuse.png"), None, (0.805, 0.0, 0.195, 0.4)),
}
HAIR_CELLS = {
    hair: (black_hair(SYSTEM / "hair/long01/long01_diffuse.png", [0.4, 0.34, 0.31]), None, (0.0, 0.0, 0.74, 1.0)),
    lashes: (black_hair(next((SYSTEM / "eyelashes/eyelashes01").glob("*.png")), [0.5, 0.45, 0.45]), None, (0.745, 0.0, 0.25, 0.4)),
}


def bake_group(name, cells, size, with_alpha=False):
    """One texture for several objects. Only what is visible is copied into it, so nothing hidden is ever published."""
    for obj, (image, normal, (x, y, w, h)) in cells.items():
        old = obj.data.uv_layers.active
        old.name = "source"
        coords = np.empty(len(old.data) * 2, np.float32)
        old.data.foreach_get("uv", coords)
        coords = coords.reshape(-1, 2)
        low, high = coords.min(0), coords.max(0)
        scale = min(w / (high[0] - low[0]), h / (high[1] - low[1])) * 0.985
        new = obj.data.uv_layers.new(name="atlas")
        new.data.foreach_set("uv", ((coords - low) * scale + [x + w * 0.0075, y + h * 0.0075]).ravel())
        obj.data.uv_layers.active = new
        obj.data.materials.clear()
        material = bpy.data.materials.new(f"bake_{obj.name}")
        material.use_nodes = True
        obj.data.materials.append(material)

    def bake(channel, color_space, background):
        target = bpy.data.images.new(f"{name}_{channel}", size, size, alpha=False)
        target.colorspace_settings.name = color_space
        target.generated_color = background
        for obj, (image, normal, _cell) in cells.items():
            tree = obj.data.materials[0].node_tree
            tree.nodes.clear()
            out = tree.nodes.new("ShaderNodeOutputMaterial")
            emit = tree.nodes.new("ShaderNodeEmission")
            tree.links.new(emit.outputs[0], out.inputs[0])
            source = image
            if channel == "normal":
                source = image_from(f"{obj.name}_n", pixels(normal), color=False) if normal else None
                emit.inputs[0].default_value = (0.5, 0.5, 1, 1)
            if source:
                texture = tree.nodes.new("ShaderNodeTexImage")
                texture.image = source
                layer = tree.nodes.new("ShaderNodeUVMap")
                layer.uv_map = "source"
                tree.links.new(layer.outputs[0], texture.inputs[0])
                tree.links.new(texture.outputs["Alpha" if channel == "alpha" else "Color"], emit.inputs[0])
            result = tree.nodes.new("ShaderNodeTexImage")
            result.image = target
            tree.nodes.active = result
        scene.render.engine = "CYCLES"
        scene.cycles.samples = 1
        scene.cycles.device = "CPU"
        select(*cells)
        bpy.ops.object.bake(type="EMIT", margin=8, use_clear=False)
        data = np.empty(size * size * 4, np.float32)
        target.pixels.foreach_get(data)
        return data.reshape(size, size, 4)

    color = bake("color", "sRGB", (0.05, 0.04, 0.04, 1))
    if with_alpha:
        color[..., 3] = bake("alpha", "Non-Color", (0, 0, 0, 1))[..., 0]
    final = image_from(f"T_{name}", color)
    normal = None
    if any(n for _i, n, _c in cells.values()):
        normal = image_from(f"T_{name}_Normal", bake("normal", "Non-Color", (0.5, 0.5, 1, 1)), color=False)
    return final, normal


def paint_brows(skin):
    """The brows come as cards in front of the skin. Painted onto it they stay soft at any distance and follow the face."""
    size = skin.size[0]
    alpha = plain(next((SYSTEM / "eyebrows/eyebrow001").glob("*.png")))
    mask = bpy.data.images.new("brow_mask", size, size, alpha=False)
    mask.colorspace_settings.name = "Non-Color"
    brows.data.materials.clear()
    source = bpy.data.materials.new("brow_source")
    source.use_nodes = True
    brows.data.materials.append(source)
    tree = source.node_tree
    tree.nodes.clear()
    texture = tree.nodes.new("ShaderNodeTexImage")
    texture.image = alpha
    emit = tree.nodes.new("ShaderNodeEmission")
    out = tree.nodes.new("ShaderNodeOutputMaterial")
    tree.links.new(texture.outputs["Alpha"], emit.inputs[0])
    tree.links.new(emit.outputs[0], out.inputs[0])
    nodes = body.data.materials[0].node_tree.nodes
    result = nodes.new("ShaderNodeTexImage")
    result.image = mask
    nodes.active = result
    select(body, brows)
    scene.cycles.samples = 16
    bpy.ops.object.bake(type="EMIT", margin=0, use_selected_to_active=True, cage_extrusion=0.012, max_ray_distance=0.024)
    amount = np.empty(size * size * 4, np.float32)
    mask.pixels.foreach_get(amount)
    amount = np.clip(amount.reshape(size, size, 4)[..., :1] * 0.85, 0, 1)
    print(f"BROWS {float((amount > 0.3).sum()):.0f} pixels")
    color = np.empty(size * size * 4, np.float32)
    skin.pixels.foreach_get(color)
    color = color.reshape(size, size, 4)
    color[..., :3] = color[..., :3] * (1 - amount) + np.array([0.13, 0.095, 0.08], np.float32) * amount
    skin.pixels.foreach_set(color.ravel())
    skin.update()
    bpy.data.objects.remove(brows, do_unlink=True)


def make_material(name, color, normal, roughness, masked=False):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    tree = material.node_tree
    shader = tree.nodes["Principled BSDF"]
    shader.inputs["Roughness"].default_value = roughness
    texture = tree.nodes.new("ShaderNodeTexImage")
    texture.image = color
    color.pack()
    tree.links.new(texture.outputs["Color"], shader.inputs["Base Color"])
    if masked:
        # The exporter reads "alpha > threshold" as alpha mode MASK.
        cut = tree.nodes.new("ShaderNodeMath")
        cut.operation = "GREATER_THAN"
        cut.inputs[1].default_value = 0.42
        tree.links.new(texture.outputs["Alpha"], cut.inputs[0])
        tree.links.new(cut.outputs[0], shader.inputs["Alpha"])
    else:
        material.use_backface_culling = True
    if normal:
        normal.pack()
        image = tree.nodes.new("ShaderNodeTexImage")
        image.image = normal
        bump = tree.nodes.new("ShaderNodeNormalMap")
        bump.inputs["Strength"].default_value = 0.7
        tree.links.new(image.outputs["Color"], bump.inputs["Color"])
        tree.links.new(bump.outputs["Normal"], shader.inputs["Normal"])
    return material


def finish(cells, material):
    for obj in cells:
        obj.data.materials.clear()
        obj.data.materials.append(material)
        obj.data.uv_layers.remove(obj.data.uv_layers["source"])


groups = [
    (SKIN_CELLS, "Skin", 2048, 0.66, False),
    (SUIT_CELLS, "Suit", 2048, 0.92, False),
    (HAIR_CELLS, "Hair", 2048, 0.62, True),
]
for cells, name, size, roughness, masked in groups:
    baked, normals = bake_group(name, cells, size, with_alpha=masked)
    if name == "Skin":
        paint_brows(baked)
    finish(cells, make_material(f"MAT_Receptionist_{name}", baked, normals, roughness, masked))
bpy.context.view_layer.update()


# ---- Meshes ----------------------------------------------------------------------------------------------------------

head_z = rig.data.bones["head"].head_local.z
chest_z = rig.data.bones["clavicle_l"].head_local.z - 0.05
to_head = hair.vertex_groups.get("head") or hair.vertex_groups.new(name="head")
others = [g for g in hair.vertex_groups if g.name != "head"]
for group in others:
    hair.vertex_groups.remove(group)
to_chest = hair.vertex_groups.new(name="spine_03")
for vertex in hair.data.vertices:
    # Long hair follows the head at the top and lies on the back below it.
    t = min(max((vertex.co.z - chest_z) / (head_z + 0.03 - chest_z), 0), 1)
    weight = t * t * (3 - 2 * t)
    to_head.add([vertex.index], weight, "REPLACE")
    to_chest.add([vertex.index], 1 - weight, "REPLACE")


def join(name, *objects):
    select(*objects)
    bpy.ops.object.join()
    objects[0].name = objects[0].data.name = name
    return objects[0]


def tidy(obj):
    """At most four bones per vertex, only morphs of the contract, no leftovers of the generator."""
    if not obj.name.startswith("CH_Receptionist_Face"):
        obj.shape_key_clear()
    for key in list(obj.data.shape_keys.key_blocks if obj.data.shape_keys else []):
        if key.name != "Basis" and key.name not in MORPHS:
            obj.shape_key_remove(key)
    bones = set(rig.data.bones.keys())
    for group in list(obj.vertex_groups):
        if group.name not in bones:
            obj.vertex_groups.remove(group)
    select(obj)
    bpy.ops.object.vertex_group_limit_total(limit=4)
    bpy.ops.object.vertex_group_clean(limit=0.01)
    bpy.ops.object.vertex_group_normalize_all(lock_active=False)
    for modifier in list(obj.modifiers):
        obj.modifiers.remove(modifier)
    modifier = obj.modifiers.new("Armature", "ARMATURE")
    modifier.object = rig
    obj.parent = rig
    bpy.ops.object.shade_smooth()


face = join("CH_Receptionist_Face", body, eyes, teeth, tongue)
face_hair = lashes
face_hair.name = face_hair.data.name = "CH_Receptionist_FaceHair"
hands.name = hands.data.name = "CH_Receptionist_Hands"
hair.name = hair.data.name = "CH_Receptionist_Hair"
suit = join("CH_Receptionist_Suit", suit, shoes)
parts = [face, face_hair, hands, hair, suit]
for part in parts:
    tidy(part)

rig.name = rig.data.name = "ARM_Salesperson"
bpy.data.objects.remove(bpy.data.objects["Human"], do_unlink=True) if "Human" in bpy.data.objects else None
rig.data.bones["head"].name = "Head"


# ---- Animation -------------------------------------------------------------------------------------------------------

motion = Body(
    bones=[b.name for b in rig.data.bones],
    parent={b.name: b.parent.name if b.parent else None for b in rig.data.bones},
    rest={b.name: b.matrix_local.to_3x3() for b in rig.data.bones},
    head={b.name: b.head_local.copy() for b in rig.data.bones},
)


def make_action(name, clip, seconds):
    action = bpy.data.actions.new(f"ACT_{name}")
    action.use_fake_user = True
    rig.animation_data_create().action = action
    last = {}
    count = round(seconds * scene.render.fps)
    for index in range(count + 1):
        frame = index * seconds * scene.render.fps / count
        basis, place = clip(motion, index * seconds / count)
        for bone, rotation in basis.items():
            pose = rig.pose.bones[bone]
            pose.rotation_mode = "QUATERNION"
            if bone in last and last[bone].dot(rotation) < 0:
                rotation.negate()
            last[bone] = rotation.copy()
            pose.rotation_quaternion = rotation
            pose.keyframe_insert("rotation_quaternion", frame=frame)
        rig.pose.bones["pelvis"].location = place
        rig.pose.bones["pelvis"].keyframe_insert("location", frame=frame)
    # Curves with handles would be exported as cubic splines; the compression for the web destroys their tangents (she trembled).
    for layer in action.layers:
        for strip in layer.strips:
            for bag in strip.channelbags:
                for curve in bag.fcurves:
                    for key in curve.keyframe_points:
                        key.interpolation = "LINEAR"
    return action


actions = {name: make_action(name, *definition) for name, definition in CLIPS.items()}
rig.animation_data.action = actions["idle"]


# ---- Export ----------------------------------------------------------------------------------------------------------

def triangles(objects):
    return sum(len(p.vertices) - 2 for o in objects for p in o.data.polygons)


def reduce_mesh(obj, ratio):
    select(obj)
    modifier = obj.modifiers.new("Reduce", "DECIMATE")
    modifier.ratio = ratio
    bpy.ops.object.modifier_move_to_index(modifier=modifier.name, index=0)
    bpy.ops.object.modifier_apply(modifier=modifier.name)


def smooth_mesh(obj):
    """The outline of the hair is made of long straight edges, which shows against a bright wall."""
    select(obj)
    modifier = obj.modifiers.new("Smooth", "SUBSURF")
    modifier.levels = 1
    bpy.ops.object.modifier_move_to_index(modifier=modifier.name, index=0)
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    bpy.ops.object.vertex_group_limit_total(limit=4)
    bpy.ops.object.vertex_group_normalize_all(lock_active=False)


def export(tier):
    for part in parts:
        print(f"MESH {tier} {part.name} {triangles([part])}")
    print(f"TRIANGLES {tier} {triangles(parts)}")
    select(rig, *parts)
    bpy.ops.export_scene.gltf(
        filepath=str(OUT / f"receptionist_{tier}.glb"), use_selection=True, export_format="GLB",
        export_animation_mode="ACTIONS", export_force_sampling=False, export_optimize_animation_size=True,
        export_morph=True, export_morph_normal=False, export_morph_animation=False, export_skins=True,
        export_influence_nb=4, export_def_bones=False, export_yup=True, export_image_format="WEBP", export_image_quality=95,
        export_materials="EXPORT", export_cameras=False, export_lights=False, export_extras=False,
        export_try_sparse_sk=True,
    )


def render_previews():
    world = bpy.data.worlds.new("w")
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.8, 0.82, 0.85, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.8
    lamp = bpy.data.objects.new("key", bpy.data.lights.new("key", "AREA"))
    lamp.data.energy, lamp.data.size, lamp.location = 70, 2, (1.6, -2.4, 2.7)
    lamp.rotation_euler = (Vector((0, 0, 1.3)) - lamp.location).to_track_quat("-Z", "Y").to_euler()
    camera = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    for obj in (lamp, camera):
        scene.collection.objects.link(obj)
    scene.camera = camera
    scene.render.engine = "BLENDER_EEVEE_NEXT"
    scene.eevee.taa_render_samples = 16

    def shot(name, position, target, lens, size):
        camera.location = position
        camera.data.lens = lens
        camera.rotation_euler = (Vector(target) - Vector(position)).to_track_quat("-Z", "Y").to_euler()
        scene.render.resolution_x, scene.render.resolution_y = size
        scene.render.filepath = str(PREVIEW / f"{name}.png")
        bpy.ops.render.render(write_still=True)

    moments = {"idle": 1, "listening": 1.6, "thinking": 1, "talking": 1.6, "explaining": 1.8, "waving": 1.1, "greeting": 2.8,
               "goodbye": 0.6, "pointing": 1.4, "walking": 0.27, "strolling": 0.36, "climbing": 0.1, "descending": 0.1}
    for name, second in moments.items():
        rig.animation_data.action = actions[name]
        scene.frame_set(round(second * 30))
        shot(f"clip_{name}", (0.9, -3.3, 1.35), (0, 0, 0.86), 58, (330, 620))
    rig.animation_data.action = actions["idle"]
    scene.frame_set(0)
    z = motion.head["Head"].z + 0.09
    shot("face_neutral", (0.22, -0.95, z + 0.02), (0, 0, z), 75, (420, 520))
    for name, values in {
        "face_smile": {"mouthSmileLeft": 0.5, "mouthSmileRight": 0.5}, "face_aa": {"viseme_aa": 1},
        "face_O": {"viseme_O": 1}, "face_blink": {"eyeBlinkLeft": 1, "eyeBlinkRight": 1},
    }.items():
        for mesh in (face, face_hair):
            for key in mesh.data.shape_keys.key_blocks:
                key.value = values.get(key.name, 0)
        shot(name, (0, -0.95, z - 0.02), (0, 0, z - 0.03), 105, (420, 520))
    for mesh in (face, face_hair):
        for key in mesh.data.shape_keys.key_blocks:
            key.value = 0


smooth_mesh(hair)
reduce_mesh(suit, 0.6)
reduce_mesh(hands, 0.5)
if PREVIEW:
    PREVIEW.mkdir(parents=True, exist_ok=True)
    render_previews()
export("desktop")
reduce_mesh(suit, 0.5)
reduce_mesh(hair, 0.18)
reduce_mesh(hands, 0.6)
export("mobile")
print("DONE")
