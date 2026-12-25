"""PBR material library (MAT_*). Colours were sampled by eye from the reference photos.

Two glass materials use a render-only node set (Fresnel reflections) and carry an `itla_web_alpha` property;
export_glb.py swaps them for plain alpha-blended Principled versions that three.js can draw cheaply.
"""
import os

import bpy

from itla_lib import geo

TEX = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "textures"))


def srgb(*c):
    return tuple(((v / 255 + 0.055) / 1.055) ** 2.4 if v > 10 else v / 255 / 12.92 for v in c) + (1.0,)


def image(nt, name, colorspace="sRGB"):
    for ext in (".jpg", ".png"):
        for sub in ("", "branding"):
            p = os.path.join(TEX, sub, name + ext)
            if os.path.exists(p):
                n = nt.nodes.new("ShaderNodeTexImage")
                n.image = bpy.data.images.load(p, check_existing=True)
                n.image.colorspace_settings.name = colorspace
                return n
    raise FileNotFoundError(f"texture {name} not found in {TEX}; run make_textures.py / make_branding.py")


def pbr(name, color=(200, 200, 200), rough=0.5, metal=0.0, tex=None, size=1.0, normal=None, nstr=1.0, rmap=None,
        emit=None, alpha=None, ior=1.45, coat=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = srgb(*color)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["IOR"].default_value = ior
    b.inputs["Coat Weight"].default_value = coat
    m.diffuse_color = srgb(*color)
    m.use_backface_culling = True
    if tex:
        t = image(nt, tex)
        nt.links.new(t.outputs["Color"], b.inputs["Base Color"])
        if alpha == "tex":
            nt.links.new(t.outputs["Alpha"], b.inputs["Alpha"])
    if rmap:
        # through the green channel, so the glTF exporter can reuse the file as a metallicRoughness texture
        sep = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(image(nt, rmap, "Non-Color").outputs["Color"], sep.inputs[0])
        nt.links.new(sep.outputs["Green"], b.inputs["Roughness"])
    if normal:
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nm.inputs["Strength"].default_value = nstr
        nt.links.new(image(nt, normal, "Non-Color").outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], b.inputs["Normal"])
    if emit:
        b.inputs["Emission Color"].default_value = srgb(*emit[0])
        b.inputs["Emission Strength"].default_value = emit[1]
    geo.UV_SIZE[name] = size
    return m


def glass(name, tint, transmit, body=None, body_mix=0.0, reflect=1.0, base_reflect=0.0, web_alpha=0.15, web_rough=0.05, from_inside=None):
    """Architectural glass as a single sheet: transparent (or milky) body under a Fresnel mirror layer."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    N = nt.nodes.new
    out, top, fres, glos, clear = N("ShaderNodeOutputMaterial"), N("ShaderNodeMixShader"), N("ShaderNodeLayerWeight"), N("ShaderNodeBsdfGlossy"), N("ShaderNodeBsdfTransparent")
    clear.inputs[0].default_value = tuple(v * transmit for v in srgb(*tint)[:3]) + (1,)
    m.use_backface_culling = bool(from_inside)  # in the web export such a pane is drawn from the street side only
    if from_inside:  # looking out of a room the facade glass is much clearer than looking in (photos 06, 17, 19)
        geom, mix = N("ShaderNodeNewGeometry"), N("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.inputs["A"].default_value = clear.inputs[0].default_value
        mix.inputs["B"].default_value = (from_inside, from_inside, from_inside, 1)
        nt.links.new(geom.outputs["Backfacing"], mix.inputs["Factor"])
        nt.links.new(mix.outputs["Result"], clear.inputs[0])
    glos.inputs["Roughness"].default_value = 0.0 if body is None else 0.06
    glos.inputs["Color"].default_value = (0.72, 0.84, 1.0, 1) if base_reflect else (1, 1, 1, 1)
    fres.inputs["Blend"].default_value = 0.22
    mul = N("ShaderNodeMath")
    mul.operation, mul.inputs[1].default_value, mul.inputs[2].default_value = "MULTIPLY_ADD", reflect, base_reflect
    mul.use_clamp = True
    nt.links.new(fres.outputs["Fresnel"], mul.inputs[0])
    under = clear
    if body:
        tl, df, a, b2 = N("ShaderNodeBsdfTranslucent"), N("ShaderNodeBsdfDiffuse"), N("ShaderNodeMixShader"), N("ShaderNodeMixShader")
        tl.inputs[0].default_value = df.inputs[0].default_value = srgb(*body)
        a.inputs[0].default_value, b2.inputs[0].default_value = 0.45, body_mix
        nt.links.new(tl.outputs[0], a.inputs[1])
        nt.links.new(df.outputs[0], a.inputs[2])
        nt.links.new(clear.outputs[0], b2.inputs[1])
        nt.links.new(a.outputs[0], b2.inputs[2])
        under = b2
    nt.links.new(mul.outputs[0], top.inputs[0])
    nt.links.new(under.outputs[0], top.inputs[1])
    nt.links.new(glos.outputs[0], top.inputs[2])
    nt.links.new(top.outputs[0], out.inputs[0])
    m["itla_web_alpha"], m["itla_web_rough"] = web_alpha, web_rough
    m["itla_web_color"] = list(srgb(*(body or tint)))[:3]
    m.diffuse_color = (*srgb(*(body or tint))[:3], web_alpha)
    geo.UV_SIZE[name] = 1.0
    return m


def create_materials():
    pbr("MAT_Floor_ConcreteTile", tex="T_ConcreteTile_BaseColor", rmap="T_ConcreteTile_Roughness", normal="T_ConcreteTile_Normal", nstr=0.5, size=2.4)
    pbr("MAT_Skirting_Concrete", tex="T_Concrete_BaseColor", rough=0.55, size=1.2)
    pbr("MAT_Floor_BlackTile", tex="T_BlackTile_BaseColor", rough=0.32, size=1.2)
    pbr("MAT_Stair_Granite", tex="T_Granite_BaseColor", rough=0.34, size=0.55)
    pbr("MAT_Stone_Black", (30, 30, 33), 0.38)
    pbr("MAT_Wall_White", (226, 224, 222), 0.85)
    pbr("MAT_Wall_BeigePanel", tex="T_BeigePanel_BaseColor", normal="T_BeigePanel_Normal", nstr=0.35, rough=0.78, size=0.5)
    pbr("MAT_Wall_WoodPanel", tex="T_WoodPanel_BaseColor", rmap="T_WoodPanel_Roughness", size=1.1)
    pbr("MAT_Wall_Brick", tex="T_Brick_BaseColor", normal="T_Brick_Normal", nstr=0.9, rough=0.85, size=(1.0, 0.84))
    pbr("MAT_Wall_Moss", tex="T_Moss_BaseColor", normal="T_Moss_Normal", nstr=1.0, rough=0.95, size=0.30)
    pbr("MAT_Ceiling_Graphite", (68, 73, 88), 0.8)
    pbr("MAT_Trim_Black", (24, 24, 27), 0.45)
    pbr("MAT_Column_Slate", (52, 55, 66), 0.6)
    pbr("MAT_Metal_Chrome", (205, 205, 208), 0.16, 1.0)
    pbr("MAT_Metal_BlackSteel", (28, 28, 31), 0.42, 0.6)
    pbr("MAT_Metal_DarkTube", (96, 96, 100), 0.28, 1.0)
    pbr("MAT_Light_Emissive", (255, 255, 255), 0.5, emit=((255, 250, 242), 14.0))
    pbr("MAT_Glass_Edge", (118, 168, 156), 0.15)
    glass("MAT_Glass_Clear", (236, 246, 243), 0.97, reflect=1.0, web_alpha=0.12)
    glass("MAT_Glass_Frosted", (214, 230, 228), 0.75, body=(222, 233, 234), body_mix=0.80, reflect=0.8, web_alpha=0.80, web_rough=0.35)
    glass("MAT_Glass_FacadeTinted", (26, 31, 42), 0.22, reflect=1.0, base_reflect=0.09, web_alpha=0.94, web_rough=0.04, from_inside=0.60)
    pbr("MAT_Brand_LogoBand", tex="T_LogoBand_BaseColor", rough=0.35, size=(0.54, 0.19))
    pbr("MAT_Brand_Chevron", tex="T_ChevronBand_BaseColor", rough=0.35)
    pbr("MAT_Brand_EntranceBanner", tex="T_EntranceBanner_BaseColor", rough=0.4)
    pbr("MAT_Brand_Pylon", tex="T_Pylon_BaseColor", rough=0.4)
    pbr("MAT_Brand_Red", (190, 14, 36), 0.38)
    pbr("MAT_Brand_White", (246, 246, 244), 0.4)
    pbr("MAT_Sign_Gold", (214, 184, 118), 0.32, 0.7)
    for s in ("HR", "Claude", "Scratch", "Kitchen", "Reception", "Apple", "Microsoft", "Google", "OpenAI", "Meta", "Director"):
        pbr("MAT_Sign_" + s, tex="T_Sign_" + s, rough=0.35, alpha="tex")
    pbr("MAT_Sign_ExitArrow", tex="T_Sign_ExitArrow", rough=0.35)
    pbr("MAT_Values_Posters", tex="T_Values_Posters", rough=0.45, alpha="tex")
    pbr("MAT_Values_Banners", tex="T_Values_Banners", rough=0.45, alpha="tex")
    pbr("MAT_Sign_Hours", tex="T_HoursPlate", rough=0.4, alpha="tex")
    pbr("MAT_Sign_WCDoorA", tex="T_WCDoor_A", rough=0.35)
    pbr("MAT_Sign_WCDoorE", tex="T_WCDoor_E", rough=0.35)
    # exterior
    pbr("MAT_Facade_Graphite", (74, 77, 86), 0.55)
    pbr("MAT_Facade_GreyEdge", (128, 134, 143), 0.5)
    pbr("MAT_Facade_Cream", (232, 226, 200), 0.6)
    pbr("MAT_Facade_Soffit", (190, 178, 160), 0.7)
    pbr("MAT_Ground_Paver", tex="T_Paver_BaseColor", normal="T_Paver_Normal", nstr=0.8, rough=0.85, size=1.5)
    pbr("MAT_Ground_CurbBrick", (128, 88, 80), 0.88)
    pbr("MAT_Metal_Galvanised", (150, 150, 150), 0.55, 0.5)
    pbr("MAT_Ground_Asphalt", (92, 92, 92), 0.92)
    # furniture
    pbr("MAT_Table_WhiteGloss", (236, 236, 236), 0.16)
    pbr("MAT_Chair_BlackLeather", (30, 30, 33), 0.42)
    pbr("MAT_Plastic_Red", (172, 40, 34), 0.45)
    pbr("MAT_Plastic_Yellow", (214, 160, 34), 0.45)
    pbr("MAT_Plastic_Black", (30, 30, 32), 0.45)
    pbr("MAT_Plastic_White", (232, 232, 230), 0.4)
    pbr("MAT_Curtain_Burgundy", (58, 28, 32), 0.9)
    pbr("MAT_Curtain_Brown", (52, 36, 29), 0.95)
    pbr("MAT_Leather_Burgundy", (80, 18, 30), 0.72)
    pbr("MAT_Fabric_Grey", (70, 70, 74), 0.95)
    pbr("MAT_Fabric_Dark", (40, 40, 43), 0.95)
    pbr("MAT_Blind_Teal", (132, 172, 180), 0.8)
    pbr("MAT_Wood_Oak", (178, 122, 72), 0.5)
    pbr("MAT_Wood_ShelfBrown", (112, 76, 56), 0.55)
    pbr("MAT_Plastic_Blue", (24, 74, 168), 0.4)
    pbr("MAT_Plastic_Green", (72, 168, 62), 0.45)
    pbr("MAT_Field_Green", (96, 178, 44), 0.6)
    pbr("MAT_AC_Column", (96, 92, 98), 0.35, 0.5)
    pbr("MAT_Cardboard", (170, 122, 78), 0.85)
    pbr("MAT_Wood_DarkFrame", (74, 42, 34), 0.45)
    pbr("MAT_Wood_WalnutTop", tex="T_WalnutTop_BaseColor", rough=0.4, size=1.2)
    pbr("MAT_Screen_Off", (16, 17, 20), 0.12)
    pbr("MAT_Laptop_Grey", (128, 131, 138), 0.35, 0.7)
    pbr("MAT_Paper", (224, 214, 192), 0.8)
    pbr("MAT_Book_Purple", (120, 36, 96), 0.6)
    pbr("MAT_Leaf_Green", (62, 104, 44), 0.6)
    pbr("MAT_Leaf_Moss", (62, 96, 46), 0.8)
    pbr("MAT_Flower_Yellow", (236, 190, 36), 0.6)
    pbr("MAT_Water_Blue", (40, 88, 176), 0.12)
    pbr("MAT_Boiler_Red", (184, 28, 34), 0.3)
    pbr("MAT_Brass", (176, 140, 84), 0.3, 1.0)
    for n in ("MAT_Leaf_Green", "MAT_Leaf_Moss", "MAT_Curtain_Burgundy", "MAT_Curtain_Brown", "MAT_Glass_Clear", "MAT_Glass_Frosted"):
        bpy.data.materials[n].use_backface_culling = False
