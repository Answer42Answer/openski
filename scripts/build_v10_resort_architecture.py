#!/usr/bin/env python3
"""
Blender 5.2 LTS V10 AAA Resort Architecture, Lift Fleet & Multi-Species Forest Generator
Generates high-detail, hero-quality 3D assets:
1. base_lodge.glb      — Grand Jiangjunshan Ski Hall (A/B区雪具大厅) with exposed cedar A-frame trusses,
                         mullioned glass curtain walls, warm interior mezzanine, terraced stone plaza,
                         VIP canopy, rooftop snow cornices, and outdoor ski/snowboard racks!
2. summit_lodge.glb    — Iconic 1325m Guangmingding Sunset Cafe & Observatory (光明顶夕阳咖啡屋) with
                         cantilevered timber deck, glass pavilion, outdoor cafe tables & umbrellas,
                         glowing alpine firepit, ski racks, and 1325m Summit Milestone Monument!
3. resort_chalet.glb   — Surrounding Alpine Ski School / Rental / Hot-Drink Timber Chalet for village plazas!
4. gondola_pro.glb     — Doppelmayr Omega V 8-seat panoramic gondola with octagonal chamfered cabin,
                         interior benches, loaded colorful skis/boards in side racks, and 4-wheel cable carriage!
5. chairlift_pro.glb   — Detachable 6-seat high-speed orange bubble chairlift WITH seated skier passengers!
6. lift_terminal.glb   — Detailed Doppelmayr Uni-G bullwheel station with angled glass fascia & catwalks!
7. lift_pylon.glb      — Galvanized steel pylon tower with maintenance ladder, safety cage, sheave trains & yellow pad!
8. pine_larch.glb      — Second conifer species: Broad Altay snow-laden Fir + companion sapling cluster!
"""

import os
import math
import random
import bpy
import bmesh
from mathutils import Vector

OUT_DIR = "/Users/yim/Documents/VibeProject/雪场模拟/public/models"
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color, roughness=0.5, metallic=0.0, coat=0.0, emission=None, emission_strength=0.0, alpha=1.0):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = coat
        if emission is not None and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
            bsdf.inputs["Emission Strength"].default_value = emission_strength
        if alpha < 1.0 and "Alpha" in bsdf.inputs:
            bsdf.inputs["Alpha"].default_value = alpha
            if hasattr(mat, "blend_method"):
                mat.blend_method = 'BLEND'
    return mat


def set_smooth(obj):
    if obj.type != 'MESH':
        return
    for p in obj.data.polygons:
        p.use_smooth = True


def create_box(name, size, loc=(0, 0, 0), rot=(0, 0, 0), mat=None, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel > 0:
        mod = obj.modifiers.new("Bevel", 'BEVEL')
        mod.width = bevel
        mod.segments = 2
        bpy.ops.object.modifier_apply(modifier="Bevel")
    if mat:
        obj.data.materials.append(mat)
    set_smooth(obj)
    return obj


def create_cyl(name, radius, depth, loc=(0, 0, 0), rot=(0, 0, 0), verts=14, mat=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    if mat:
        obj.data.materials.append(mat)
    set_smooth(obj)
    return obj


def create_cone(name, r1, r2, depth, loc=(0, 0, 0), rot=(0, 0, 0), verts=14, mat=None):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    if mat:
        obj.data.materials.append(mat)
    set_smooth(obj)
    return obj


def join_and_export(root_obj, extras, filename):
    bpy.ops.object.select_all(action='DESELECT')
    for o in [root_obj] + extras:
        o.select_set(True)
    bpy.context.view_layer.objects.active = root_obj
    bpy.ops.object.join()
    path = os.path.join(OUT_DIR, filename)
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_normals=True, export_materials='EXPORT')
    print(f"Exported {filename} ({os.path.getsize(path)/1024:.1f} KB, tris={len(root_obj.data.polygons)})")


def add_ski_rack_cluster(parts, cx, cy, cz, yaw, m_wood, m_red, m_blue, m_white, m_dark):
    """Add an outdoor wooden ski/snowboard rack loaded with colorful skis & boards!"""
    c, s = math.cos(yaw), math.sin(yaw)

    def wp(lx, ly, lz):
        return (cx + lx * c - ly * s, cy + lx * s + ly * c, cz + lz)

    parts.append(create_box("rk_base", (2.8, 0.65, 0.10), loc=wp(0, 0, 0.05), rot=(0, 0, yaw), mat=m_wood, bevel=0.02))
    parts.append(create_box("rk_bar", (2.7, 0.12, 0.12), loc=wp(0, 0, 0.95), rot=(0, 0, yaw), mat=m_wood, bevel=0.02))
    parts.append(create_box("rk_legL", (0.12, 0.55, 1.05), loc=wp(-1.28, 0, 0.52), rot=(0, 0, yaw), mat=m_wood))
    parts.append(create_box("rk_legR", (0.12, 0.55, 1.05), loc=wp(1.28, 0, 0.52), rot=(0, 0, yaw), mat=m_wood))
    palette = [m_red, m_blue, m_white, m_dark, m_red, m_blue]
    for i, ox in enumerate((-1.0, -0.6, -0.2, 0.25, 0.65, 1.02)):
        mat = palette[i % len(palette)]
        w = 0.22 if i in (2, 5) else 0.10
        parts.append(create_box(f"rk_eq_{i}", (w, 0.03, 1.62), loc=wp(ox, 0.10, 0.82), rot=(0.14, 0, yaw), mat=mat, bevel=0.008))


def build_base_lodge():
    """Grand Jiangjunshan Base Ski Hall (A/B区雪具大厅) with A-frame timber atrium, mullions, terrace & racks."""
    clear_scene()
    m_stone = make_mat("LodgeStone", (0.28, 0.30, 0.34), roughness=0.86)
    m_plaza = make_mat("PlazaPaver", (0.44, 0.47, 0.52), roughness=0.78)
    m_timber = make_mat("CedarGlulam", (0.48, 0.28, 0.14), roughness=0.58)
    m_dark = make_mat("ArchSteel", (0.11, 0.13, 0.16), roughness=0.34, metallic=0.78)
    m_glass = make_mat("CurtainGlass", (0.10, 0.18, 0.26), roughness=0.06, metallic=0.86, coat=1.0)
    m_warm = make_mat("WarmLobby", (1.0, 0.82, 0.52), roughness=0.2, emission=(1.0, 0.74, 0.38), emission_strength=1.45)
    m_red = make_mat("ResortRed", (0.86, 0.12, 0.08), roughness=0.30, coat=0.6)
    m_blue = make_mat("SkiBlue", (0.12, 0.45, 0.85), roughness=0.30, coat=0.6)
    m_snow = make_mat("RoofSnow", (0.90, 0.94, 0.98), roughness=0.48)

    # Deep stone foundation plinth + snow-cleared outdoor arrival terrace
    plinth = create_box("plinth", (58.0, 34.0, 9.0), loc=(0, 2.0, -4.2), mat=m_stone, bevel=0.18)
    parts = []
    parts.append(create_box("terrace", (56.0, 12.0, 0.45), loc=(0, 14.0, 0.22), mat=m_plaza, bevel=0.08))

    # Left & Right 2-story cedar & slate wings
    for sx in (-17.5, 17.5):
        parts.append(create_box(f"wing_{sx}", (19.5, 19.0, 9.2), loc=(sx, -0.5, 4.6), mat=m_timber, bevel=0.12))
        parts.append(create_box(f"w_base_{sx}", (20.0, 19.5, 2.2), loc=(sx, -0.5, 1.1), mat=m_stone, bevel=0.08))
        # Ribbon windows with warm interior backing + dark mullions
        parts.append(create_box(f"w_win1_{sx}", (16.5, 19.3, 2.1), loc=(sx, -0.5, 3.8), mat=m_glass))
        parts.append(create_box(f"w_win2_{sx}", (16.5, 19.3, 2.1), loc=(sx, -0.5, 7.1), mat=m_warm))
        for mx in range(-7, 8, 3):
            parts.append(create_box(f"w_mul_{sx}_{mx}", (0.28, 19.6, 6.2), loc=(sx + mx, -0.5, 5.4), mat=m_dark))

    # Soaring Central Grand Glass Atrium with Exposed Glulam A-Frame Portal!
    parts.append(create_box("atrium_glass", (18.5, 21.5, 11.8), loc=(0, 0.5, 5.9), mat=m_glass, bevel=0.08))
    parts.append(create_box("atrium_core", (15.5, 17.5, 10.2), loc=(0, 0.5, 5.2), mat=m_warm))
    for mx in (-7.5, -4.5, -1.5, 1.5, 4.5, 7.5):
        parts.append(create_box(f"a_mul_{mx}", (0.30, 21.9, 11.6), loc=(mx, 0.5, 5.8), mat=m_dark))
    for mz in (3.6, 7.2, 10.4):
        parts.append(create_box(f"a_trans_{mz}", (18.9, 21.9, 0.32), loc=(0, 0.5, mz), mat=m_dark))

    # Sweeping Pitched Chalet Roofs + Central A-Frame Gable + Thick Overhanging Snow Caps
    parts.append(create_box("roof_L", (26.0, 23.5, 0.85), loc=(-15.5, -0.5, 10.5), rot=(0, math.radians(-13), 0), mat=m_dark, bevel=0.12))
    parts.append(create_box("snow_L", (25.4, 22.8, 0.62), loc=(-15.5, -0.5, 11.15), rot=(0, math.radians(-13), 0), mat=m_snow, bevel=0.22))
    parts.append(create_box("roof_R", (26.0, 23.5, 0.85), loc=(15.5, -0.5, 10.5), rot=(0, math.radians(13), 0), mat=m_dark, bevel=0.12))
    parts.append(create_box("snow_R", (25.4, 22.8, 0.62), loc=(15.5, -0.5, 11.15), rot=(0, math.radians(13), 0), mat=m_snow, bevel=0.22))

    # Central A-frame pitched gable roof over main atrium
    parts.append(create_box("gable_L", (13.2, 24.5, 0.85), loc=(-5.4, 0.5, 13.4), rot=(0, math.radians(-26), 0), mat=m_dark, bevel=0.10))
    parts.append(create_box("gable_R", (13.2, 24.5, 0.85), loc=(5.4, 0.5, 13.4), rot=(0, math.radians(26), 0), mat=m_dark, bevel=0.10))
    parts.append(create_box("gsnow_L", (12.8, 23.8, 0.58), loc=(-5.4, 0.5, 14.0), rot=(0, math.radians(-26), 0), mat=m_snow, bevel=0.20))
    parts.append(create_box("gsnow_R", (12.8, 23.8, 0.58), loc=(5.4, 0.5, 14.0), rot=(0, math.radians(26), 0), mat=m_snow, bevel=0.20))
    # Exposed cedar glulam A-frame beams on front facade
    parts.append(create_box("beam_L", (0.55, 0.85, 13.2), loc=(-5.2, 11.4, 10.2), rot=(0, math.radians(36), 0), mat=m_timber))
    parts.append(create_box("beam_R", (0.55, 0.85, 13.2), loc=(5.2, 11.4, 10.2), rot=(0, math.radians(-36), 0), mat=m_timber))

    # Entrance Porte-Cochère Canopy + Signal-Red Resort Header Signband + Stone Chimneys
    parts.append(create_box("canopy", (18.0, 6.8, 0.55), loc=(0, 13.8, 4.4), mat=m_dark, bevel=0.08))
    parts.append(create_box("canopy_red", (18.2, 0.35, 0.62), loc=(0, 17.1, 4.45), mat=m_red))
    for cx in (-7.5, 7.5):
        parts.append(create_cyl(f"can_col_{cx}", 0.32, 4.4, loc=(cx, 16.4, 2.2), verts=12, mat=m_dark))
    parts.append(create_box("chimney_L", (2.2, 2.2, 5.5), loc=(-21.0, -5.0, 11.5), mat=m_stone, bevel=0.08))
    parts.append(create_box("chimney_R", (2.2, 2.2, 5.5), loc=(21.0, -5.0, 11.5), mat=m_stone, bevel=0.08))

    # Outdoor Ski & Snowboard Racks + Illuminated Bollards along the arrival snow terrace!
    for rx in (-14.0, -8.5, 8.5, 14.0):
        add_ski_rack_cluster(parts, rx, 16.5, 0.45, 0.0, m_timber, m_red, m_blue, m_snow, m_dark)
    for bx in (-22.0, -11.0, 11.0, 22.0):
        parts.append(create_cyl(f"bol_{bx}", 0.14, 1.1, loc=(bx, 19.2, 0.95), verts=10, mat=m_dark))
        parts.append(create_cyl(f"bol_g_{bx}", 0.13, 0.25, loc=(bx, 19.2, 1.45), verts=10, mat=m_warm))

    join_and_export(plinth, parts, "base_lodge.glb")


def build_summit_lodge():
    """Iconic 1325m Guangmingding Sunset Cafe, Timber Viewing Terrace, Umbrellas & 1325m Milestone!"""
    clear_scene()
    m_stone = make_mat("SummitStone", (0.30, 0.32, 0.36), roughness=0.86)
    m_timber = make_mat("SummitCedar", (0.50, 0.30, 0.15), roughness=0.60)
    m_dark = make_mat("SummitSteel", (0.11, 0.13, 0.16), roughness=0.34, metallic=0.78)
    m_glass = make_mat("SummitGlass", (0.09, 0.17, 0.25), roughness=0.05, metallic=0.88, coat=1.0)
    m_warm = make_mat("CafeGlow", (1.0, 0.80, 0.46), roughness=0.18, emission=(1.0, 0.72, 0.35), emission_strength=1.8)
    m_fire = make_mat("FireGlow", (1.0, 0.42, 0.08), roughness=0.2, emission=(1.0, 0.38, 0.05), emission_strength=3.6)
    m_red = make_mat("SummitRed", (0.88, 0.14, 0.09), roughness=0.32, coat=0.6)
    m_blue = make_mat("SummitBlue", (0.15, 0.48, 0.86), roughness=0.32)
    m_snow = make_mat("SummitSnow", (0.92, 0.95, 0.99), roughness=0.46)

    plinth = create_box("plinth", (26.0, 18.0, 8.5), loc=(0, 0, -3.2), mat=m_stone, bevel=0.16)
    parts = []
    # Cantilevered cedar panoramic viewing deck facing West (-X) over Altay sunset!
    parts.append(create_box("deck", (34.0, 21.0, 0.65), loc=(-4.0, 0, 1.35), mat=m_timber, bevel=0.08))
    for sx in (-18.0, -11.0):
        for sy in (-7.5, 7.5):
            parts.append(create_box(f"strut_{sx}_{sy}", (0.55, 0.55, 6.5), loc=(sx, sy, -1.8), rot=(0, math.radians(-18), 0), mat=m_dark))

    # Panoramic Glass Sunset Cafe Pavilion + Interior Warm Lounge Core + Timber Ceiling Overhang
    parts.append(create_box("pav_glass", (18.5, 13.5, 5.6), loc=(2.5, 0, 4.4), mat=m_glass, bevel=0.06))
    parts.append(create_box("pav_warm", (15.2, 10.4, 4.6), loc=(2.5, 0, 4.1), mat=m_warm))
    parts.append(create_box("pav_back", (5.5, 13.8, 5.8), loc=(9.2, 0, 4.5), mat=m_stone, bevel=0.08))
    for mx in range(-6, 12, 3):
        parts.append(create_box(f"pmul_{mx}", (0.24, 13.8, 5.7), loc=(mx, 0, 4.45), mat=m_dark))
    for my in (-6.7, -2.2, 2.2, 6.7):
        parts.append(create_box(f"pmul_w_{my}", (18.8, 0.24, 5.7), loc=(2.5, my, 4.45), mat=m_dark))

    # Dramatic soaring butterfly wing roof + snow drift cap
    parts.append(create_box("roof_s", (24.5, 17.5, 0.68), loc=(1.5, 0, 7.55), rot=(0, math.radians(-7), 0), mat=m_dark, bevel=0.12))
    parts.append(create_box("roof_t", (23.8, 16.8, 0.25), loc=(1.5, 0, 7.15), rot=(0, math.radians(-7), 0), mat=m_timber))
    parts.append(create_box("roof_sn", (23.8, 16.8, 0.52), loc=(1.5, 0, 8.08), rot=(0, math.radians(-7), 0), mat=m_snow, bevel=0.22))

    # Perimeter glass & steel deck safety railings
    parts.append(create_box("rw", (0.14, 20.6, 1.12), loc=(-20.8, 0, 2.22), mat=m_glass))
    parts.append(create_box("rw_top", (0.20, 20.8, 0.08), loc=(-20.8, 0, 2.80), mat=m_dark))
    parts.append(create_box("rn", (33.6, 0.16, 1.12), loc=(-4.0, 10.3, 2.22), mat=m_dark))
    parts.append(create_box("rs", (33.6, 0.16, 1.12), loc=(-4.0, -10.3, 2.22), mat=m_dark))

    # Outdoor Cafe Tables, Resort Umbrellas, Glowing Firepit Brazier & Iconic 1325m Photo Monument!
    for tx, ty in ((-13.5, -5.2), (-13.5, 5.2), (-9.0, -5.8), (-9.0, 5.8)):
        parts.append(create_cyl(f"tbl_{tx}_{ty}", 0.85, 0.08, loc=(tx, ty, 2.45), verts=12, mat=m_timber))
        parts.append(create_cyl(f"tleg_{tx}_{ty}", 0.10, 0.80, loc=(tx, ty, 2.05), verts=8, mat=m_dark))
        parts.append(create_cyl(f"upole_{tx}_{ty}", 0.05, 2.5, loc=(tx, ty, 2.95), verts=8, mat=m_dark))
        parts.append(create_cone(f"umb_{tx}_{ty}", 1.75, 0.08, 0.65, loc=(tx, ty, 4.15), verts=8, mat=m_red if ty > 0 else m_snow))

    # Glowing outdoor sunset firepit lounge in center of deck
    parts.append(create_cyl("fire_ring", 1.35, 0.55, loc=(-14.5, 0.0, 1.95), verts=16, mat=m_stone))
    parts.append(create_cyl("fire_ember", 0.95, 0.25, loc=(-14.5, 0.0, 2.22), verts=14, mat=m_fire))

    # Iconic Red 1325m Summit Check-In Frame (将军山 1325M 打卡框) at West deck edge!
    parts.append(create_box("m_left", (0.32, 0.32, 3.2), loc=(-19.2, -1.6, 3.2), mat=m_red, bevel=0.03))
    parts.append(create_box("m_right", (0.32, 0.32, 3.2), loc=(-19.2, 1.6, 3.2), mat=m_red, bevel=0.03))
    parts.append(create_box("m_top", (0.36, 3.6, 0.48), loc=(-19.2, 0.0, 4.75), mat=m_red, bevel=0.04))

    add_ski_rack_cluster(parts, -7.8, 8.6, 1.68, 0.0, m_timber, m_red, m_blue, m_snow, m_dark)
    add_ski_rack_cluster(parts, -7.8, -8.6, 1.68, math.pi, m_timber, m_red, m_blue, m_snow, m_dark)

    join_and_export(plinth, parts, "summit_lodge.glb")


def build_resort_chalet():
    """Cozy Alpine Timber Chalet (Ski School / Hot Drink Station / Rental Shop) for surrounding resort plazas."""
    clear_scene()
    m_stone = make_mat("ChaletStone", (0.32, 0.34, 0.38), roughness=0.86)
    m_timber = make_mat("ChaletPine", (0.52, 0.32, 0.16), roughness=0.62)
    m_dark = make_mat("ChaletRoof", (0.13, 0.15, 0.19), roughness=0.38, metallic=0.68)
    m_warm = make_mat("ChaletWindow", (1.0, 0.82, 0.48), roughness=0.18, emission=(1.0, 0.74, 0.36), emission_strength=1.5)
    m_snow = make_mat("ChaletSnow", (0.92, 0.95, 0.99), roughness=0.48)
    m_red = make_mat("ChaletRed", (0.86, 0.14, 0.09), roughness=0.35)
    m_blue = make_mat("ChaletBlue", (0.14, 0.46, 0.84), roughness=0.35)

    plinth = create_box("plinth", (15.0, 11.5, 5.5), loc=(0, 0, -2.2), mat=m_stone, bevel=0.12)
    parts = []
    parts.append(create_box("porch", (14.6, 3.6, 0.35), loc=(0, 6.8, 0.35), mat=m_timber, bevel=0.05))
    parts.append(create_box("cabin", (13.6, 9.8, 5.4), loc=(0, 0, 2.9), mat=m_timber, bevel=0.10))
    # Warm mullioned chalet windows
    for wx in (-4.0, 0.0, 4.0):
        parts.append(create_box(f"cwin_{wx}", (2.3, 10.05, 1.8), loc=(wx, 0, 3.1), mat=m_warm))
        parts.append(create_box(f"cmul_{wx}", (0.16, 10.15, 1.9), loc=(wx, 0, 3.1), mat=m_dark))
    # Steep A-frame alpine roof + thick snow blanket + stone chimney
    parts.append(create_box("rl", (9.2, 12.6, 0.55), loc=(-3.8, 0.6, 6.8), rot=(0, math.radians(-30), 0), mat=m_dark, bevel=0.08))
    parts.append(create_box("rr", (9.2, 12.6, 0.55), loc=(3.8, 0.6, 6.8), rot=(0, math.radians(30), 0), mat=m_dark, bevel=0.08))
    parts.append(create_box("sl", (8.9, 12.2, 0.45), loc=(-3.8, 0.6, 7.25), rot=(0, math.radians(-30), 0), mat=m_snow, bevel=0.16))
    parts.append(create_box("sr", (8.9, 12.2, 0.45), loc=(3.8, 0.6, 7.25), rot=(0, math.radians(30), 0), mat=m_snow, bevel=0.16))
    parts.append(create_box("chim", (1.4, 1.4, 4.2), loc=(4.8, -2.5, 7.2), mat=m_stone, bevel=0.06))
    add_ski_rack_cluster(parts, -3.5, 7.2, 0.52, 0.0, m_timber, m_red, m_blue, m_snow, m_dark)

    join_and_export(plinth, parts, "resort_chalet.glb")


def build_gondola_pro():
    """Detailed Doppelmayr Omega V 8-Passenger Panoramic Gondola with loaded ski racks & 4-wheel carriage."""
    clear_scene()
    m_red = make_mat("OmegaCrimson", (0.84, 0.08, 0.07), roughness=0.18, metallic=0.35, coat=0.92)
    m_dark = make_mat("OmegaCarbon", (0.08, 0.09, 0.11), roughness=0.34, metallic=0.62)
    m_glass = make_mat("OmegaGlass", (0.06, 0.12, 0.19), roughness=0.04, metallic=0.90, coat=1.0)
    m_steel = make_mat("OmegaSteel", (0.76, 0.80, 0.84), roughness=0.22, metallic=0.92)
    m_warm = make_mat("OmegaLight", (1.0, 0.85, 0.58), roughness=0.2, emission=(1.0, 0.78, 0.42), emission_strength=1.8)
    m_blue = make_mat("RackSkiBlue", (0.14, 0.52, 0.92), roughness=0.28)
    m_white = make_mat("RackSkiWhite", (0.92, 0.94, 0.97), roughness=0.26)

    # Origin (0,0,0) = cable grip clamp + 4-wheel roller carriage riding on the haul rope!
    grip = create_box("grip", (0.38, 1.05, 0.28), loc=(0, 0, 0), mat=m_steel, bevel=0.04)
    parts = []
    for wy in (-0.38, -0.14, 0.14, 0.38):
        parts.append(create_cyl(f"gwheel_{wy}", 0.13, 0.09, loc=(0, wy, 0.06), rot=(0, math.pi / 2, 0), verts=12, mat=m_dark))
    # Swept aerodynamic suspension arm
    parts.append(create_cyl("arm_upper", 0.085, 1.55, loc=(0, -0.15, -0.75), rot=(0.18, 0, 0), verts=12, mat=m_steel))
    parts.append(create_cyl("arm_lower", 0.085, 1.45, loc=(0, -0.28, -2.05), rot=(-0.18, 0, 0), verts=12, mat=m_steel))
    parts.append(create_box("shock", (0.34, 1.35, 0.22), loc=(0, 0, -2.72), mat=m_dark, bevel=0.04))

    # Chamfered Octagonal Omega-V Cabin (2.75m W x 3.25m L)
    parts.append(create_box("bumper", (2.92, 3.42, 0.22), loc=(0, 0, -5.52), mat=m_dark, bevel=0.10))
    parts.append(create_box("skirt", (2.80, 3.30, 1.05), loc=(0, 0, -4.92), mat=m_red, bevel=0.28))
    parts.append(create_box("belt", (2.86, 3.36, 0.14), loc=(0, 0, -4.38), mat=m_dark, bevel=0.04))
    parts.append(create_box("glass", (2.68, 3.16, 1.52), loc=(0, 0, -3.62), mat=m_glass, bevel=0.24))
    parts.append(create_box("roof", (2.74, 3.22, 0.30), loc=(0, 0, -2.88), mat=m_dark, bevel=0.14))
    parts.append(create_box("vent", (1.25, 1.65, 0.14), loc=(0, 0, -2.70), mat=m_red, bevel=0.05))
    parts.append(create_box("light", (0.85, 1.30, 0.08), loc=(0, 0, -3.06), mat=m_warm))
    # Interior benches visible at silhouette/angles
    parts.append(create_box("bench_f", (2.2, 0.55, 0.35), loc=(0, 1.05, -4.65), mat=m_dark))
    parts.append(create_box("bench_b", (2.2, 0.55, 0.35), loc=(0, -1.05, -4.65), mat=m_dark))

    # Corner structural mullions + Sliding door center seam
    for sx in (-1.26, 1.26):
        for sy in (-1.46, 1.46):
            parts.append(create_cyl(f"pil_{sx}_{sy}", 0.065, 1.60, loc=(sx, sy, -3.62), verts=8, mat=m_dark))
        parts.append(create_box(f"door_{sx}", (0.06, 0.08, 2.45), loc=(sx * 1.08, 0, -4.15), mat=m_dark))

    # Exterior Ski/Snowboard Quiver Baskets WITH Visible Skis & Snowboards!
    for sx, sgn in ((-1.50, -1), (1.50, 1)):
        parts.append(create_box(f"quiv_{sx}", (0.22, 1.45, 0.78), loc=(sx, 0, -4.98), mat=m_steel, bevel=0.03))
        parts.append(create_box(f"ski1_{sx}", (0.04, 0.12, 1.75), loc=(sx + sgn * 0.03, -0.35, -4.35), rot=(0.05, 0, 0), mat=m_blue))
        parts.append(create_box(f"ski2_{sx}", (0.04, 0.12, 1.72), loc=(sx + sgn * 0.03, 0.05, -4.35), rot=(-0.04, 0, 0), mat=m_white))
        parts.append(create_box(f"brd_{sx}", (0.04, 0.26, 1.58), loc=(sx + sgn * 0.03, 0.42, -4.42), mat=m_red))

    join_and_export(grip, parts, "gondola_pro.glb")


def build_chairlift_pro():
    """6-Seat Detachable High-Speed Bubble Chairlift with Seated Skier Riders & Safety Footrests!"""
    clear_scene()
    m_steel = make_mat("ChairSteel", (0.24, 0.27, 0.32), roughness=0.30, metallic=0.88)
    m_pad = make_mat("ChairPad", (0.08, 0.09, 0.11), roughness=0.62)
    m_hood = make_mat("OrangeBubble", (0.95, 0.38, 0.05), roughness=0.08, metallic=0.30, coat=1.0)
    m_j1 = make_mat("RiderCrimson", (0.86, 0.12, 0.08), roughness=0.48)
    m_j2 = make_mat("RiderCobalt", (0.12, 0.48, 0.88), roughness=0.48)
    m_j3 = make_mat("RiderWhite", (0.90, 0.92, 0.95), roughness=0.48)

    grip = create_box("grip", (0.34, 0.78, 0.26), loc=(0, 0, 0), mat=m_steel, bevel=0.03)
    parts = []
    for wy in (-0.25, 0.25):
        parts.append(create_cyl(f"cwheel_{wy}", 0.11, 0.08, loc=(0, wy, 0.05), rot=(0, math.pi / 2, 0), verts=10, mat=m_pad))
    parts.append(create_cyl("bail_v", 0.065, 2.35, loc=(0, -0.15, -1.18), rot=(0.12, 0, 0), verts=10, mat=m_steel))
    parts.append(create_box("yoke_top", (3.25, 0.14, 0.14), loc=(0, -0.32, -2.35), mat=m_steel, bevel=0.02))
    parts.append(create_cyl("side_L", 0.05, 1.55, loc=(-1.58, -0.22, -3.10), verts=8, mat=m_steel))
    parts.append(create_cyl("side_R", 0.05, 1.55, loc=(1.58, -0.22, -3.10), verts=8, mat=m_steel))

    # Cushioned bench + curved orange bubble weather shield + lowered safety bar & footrests
    parts.append(create_box("seat", (3.15, 0.68, 0.14), loc=(0, 0.02, -3.82), mat=m_pad, bevel=0.04))
    parts.append(create_box("back", (3.15, 0.14, 0.75), loc=(0, -0.34, -3.42), mat=m_pad, bevel=0.04))
    parts.append(create_box("hood_back", (3.22, 0.12, 0.88), loc=(0, -0.42, -3.28), mat=m_hood, bevel=0.05))
    parts.append(create_box("hood_dome", (3.22, 1.18, 0.16), loc=(0, 0.08, -2.76), rot=(0.26, 0, 0), mat=m_hood, bevel=0.07))
    parts.append(create_box("safety_bar", (3.10, 0.05, 0.05), loc=(0, 0.36, -3.38), mat=m_steel))
    parts.append(create_box("foot_bar", (2.80, 0.08, 0.05), loc=(0, 0.44, -4.42), mat=m_steel))

    # 2 Seated Sculpted Skier Riders on the chairlift (brings lifts visibly to life!)
    for rx, jmat in ((-0.78, m_j1), (0.68, m_j2)):
        parts.append(create_box(f"r_torso_{rx}", (0.40, 0.28, 0.56), loc=(rx, -0.06, -3.45), mat=jmat, bevel=0.08))
        parts.append(create_cyl(f"r_head_{rx}", 0.12, 0.24, loc=(rx, -0.04, -3.02), verts=10, mat=m_pad))
        parts.append(create_box(f"r_thigh_{rx}", (0.36, 0.44, 0.16), loc=(rx, 0.18, -3.72), mat=m_pad, bevel=0.04))
        parts.append(create_box(f"r_shin_{rx}", (0.32, 0.16, 0.48), loc=(rx, 0.36, -4.08), mat=m_pad, bevel=0.04))
        parts.append(create_box(f"r_skiL_{rx}", (0.10, 1.68, 0.025), loc=(rx - 0.11, 0.42, -4.38), rot=(0.08, 0, 0), mat=m_j3))
        parts.append(create_box(f"r_skiR_{rx}", (0.10, 1.68, 0.025), loc=(rx + 0.11, 0.42, -4.38), rot=(0.08, 0, 0), mat=m_j3))

    join_and_export(grip, parts, "chairlift_pro.glb")


def build_lift_pylon_and_terminal():
    """Upgraded Lift Pylon (with safety mattress & maintenance ladder) + Doppelmayr Uni-G Terminal."""
    clear_scene()
    m_galv = make_mat("PylonGalv", (0.60, 0.64, 0.69), roughness=0.38, metallic=0.84)
    m_conc = make_mat("PylonConc", (0.46, 0.49, 0.53), roughness=0.86)
    m_rubber = make_mat("SheaveRubber", (0.08, 0.09, 0.10), roughness=0.55)
    m_pad = make_mat("SafetyPadYellow", (0.96, 0.72, 0.04), roughness=0.42)
    m_red = make_mat("PylonRed", (0.86, 0.12, 0.08), roughness=0.34)

    base = create_box("base", (2.5, 2.5, 4.2), loc=(0, 0, -1.1), mat=m_conc, bevel=0.08)
    parts = []
    parts.append(create_cone("mast", 0.64, 0.38, 13.6, loc=(0, 0, 7.2), verts=14, mat=m_galv))
    # Authentic yellow padded impact mattress wrapped around lower pylon mast!
    parts.append(create_cyl("safety_pad", 0.78, 2.35, loc=(0, 0, 1.55), verts=14, mat=m_pad))
    parts.append(create_cyl("pad_band", 0.80, 0.22, loc=(0, 0, 2.35), verts=14, mat=m_red))
    # Maintenance ladder + top catwalk + handrail cage
    parts.append(create_box("ladder", (0.42, 0.08, 12.6), loc=(0, -0.62, 7.2), mat=m_galv))
    parts.append(create_box("crossarm", (7.0, 0.58, 0.58), loc=(0, 0, 14.0), mat=m_galv, bevel=0.05))
    parts.append(create_box("catwalk", (6.8, 1.10, 0.08), loc=(0, -0.65, 13.45), mat=m_galv))
    parts.append(create_box("handrail", (6.8, 0.06, 0.95), loc=(0, -1.16, 13.95), mat=m_galv))
    parts.append(create_box("br_l", (2.6, 0.22, 0.22), loc=(-1.5, 0, 12.95), rot=(0, math.radians(-35), 0), mat=m_galv))
    parts.append(create_box("br_r", (2.6, 0.22, 0.22), loc=(1.5, 0, 12.95), rot=(0, math.radians(35), 0), mat=m_galv))
    parts.append(create_box("num_sign", (0.72, 0.10, 0.88), loc=(0, 0.48, 11.8), mat=m_pad, bevel=0.02))

    for sx in (-3.25, 3.25):
        parts.append(create_box(f"sbeam_{sx}", (0.30, 3.8, 0.30), loc=(sx, 0, 13.7), mat=m_galv, bevel=0.03))
        for wy in (-1.5, -0.9, -0.3, 0.3, 0.9, 1.5):
            parts.append(create_cyl(f"wh_{sx}_{wy}", 0.26, 0.14, loc=(sx, wy, 13.96), rot=(0, math.pi / 2, 0), verts=12, mat=m_rubber))

    join_and_export(base, parts, "lift_pylon.glb")

    # Doppelmayr Uni-G Gondola/Chairlift Station Terminal
    clear_scene()
    m_tconc = make_mat("TermConc", (0.32, 0.34, 0.38), roughness=0.86)
    m_tsteel = make_mat("TermDark", (0.12, 0.14, 0.18), roughness=0.32, metallic=0.80)
    m_tglass = make_mat("TermGlass", (0.08, 0.16, 0.24), roughness=0.05, metallic=0.88, coat=1.0)
    m_tred = make_mat("TermRed", (0.86, 0.11, 0.08), roughness=0.30, coat=0.65)
    m_tyel = make_mat("TermWheel", (0.95, 0.72, 0.05), roughness=0.34, metallic=0.38)
    m_tsnow = make_mat("TermSnow", (0.90, 0.94, 0.98), roughness=0.48)
    m_tglow = make_mat("TermWarm", (1.0, 0.82, 0.50), roughness=0.15, emission=(1.0, 0.76, 0.38), emission_strength=2.0)

    tbase = create_box("tbase", (13.0, 23.0, 10.5), loc=(0, 0, -3.2), mat=m_tconc, bevel=0.14)
    tparts = []
    # Boarding platform safety fences
    tparts.append(create_box("pf_l", (0.18, 18.0, 1.15), loc=(-5.8, 0, 2.6), mat=m_tred))
    tparts.append(create_box("pf_r", (0.18, 18.0, 1.15), loc=(5.8, 0, 2.6), mat=m_tred))
    for sx in (-4.8, 4.8):
        for sy in (-8.5, 8.5):
            tparts.append(create_box(f"tcol_{sx}_{sy}", (0.95, 0.95, 11.2), loc=(sx, sy, 7.6), mat=m_tsteel, bevel=0.06))
    # Sleek Uni-G angled glass & metallic canopy
    tparts.append(create_box("can_main", (11.8, 23.5, 3.8), loc=(0, 0, 14.6), mat=m_tsteel, bevel=0.45))
    tparts.append(create_box("can_glass", (12.0, 16.0, 2.1), loc=(0, 0, 14.7), mat=m_tglass, bevel=0.12))
    tparts.append(create_box("can_red", (12.05, 23.7, 0.55), loc=(0, 0, 12.9), mat=m_tred, bevel=0.05))
    tparts.append(create_box("can_snow", (11.2, 22.8, 0.52), loc=(0, 0, 16.75), mat=m_tsnow, bevel=0.22))
    tparts.append(create_cyl("bullwheel", 3.4, 0.52, loc=(0, 4.8, 13.45), verts=24, mat=m_tyel))
    tparts.append(create_box("op_hut", (3.4, 5.8, 3.5), loc=(4.2, -5.0, 3.8), mat=m_tsteel, bevel=0.08))
    tparts.append(create_box("op_win", (3.5, 4.4, 1.8), loc=(4.2, -5.0, 4.1), mat=m_tglow))

    join_and_export(tbase, tparts, "lift_terminal.glb")


def build_altay_fir_cluster():
    """Second Conifer Species: Broad Snow-Laden Altay Alpine Fir + Companion Sapling Cluster (pine_larch.glb)."""
    clear_scene()
    m_bark = make_mat("FirBark", (0.16, 0.10, 0.06), roughness=0.95)
    m_fir = make_mat("FirNeedle", (0.028, 0.115, 0.085), roughness=0.86)       # cooler blue-green alpine fir!
    m_fir_deep = make_mat("FirNeedleDeep", (0.015, 0.062, 0.048), roughness=0.92)
    m_snow = make_mat("FirSnow", (0.82, 0.87, 0.94), roughness=0.52)

    rng = random.Random(909)

    trunk_main = create_cone("trunk_m", 0.36, 0.05, 8.8, loc=(-0.25, 0, 4.3), verts=7, mat=m_bark)
    trunk_sub = create_cone("trunk_s", 0.20, 0.03, 5.2, loc=(1.35, 0.55, 2.5), verts=6, mat=m_bark)

    fol_mesh = bpy.data.meshes.new("FirBoughs")
    fol_obj = bpy.data.objects.new("FirBoughs", fol_mesh)
    bpy.context.collection.objects.link(fol_obj)
    fol_obj.data.materials.append(m_fir)
    fol_obj.data.materials.append(m_fir_deep)
    fol_obj.data.materials.append(m_snow)

    bm = bmesh.new()

    def populate_tree_crown(cx, cy, height_scale, rad_scale):
        # Inner dark core
        rings = [(1.3, 1.45), (2.8, 1.28), (4.3, 1.02), (5.8, 0.72), (7.2, 0.38)]
        rvert = []
        for rz, rr in rings:
            rv = []
            for i in range(7):
                a = (2 * math.pi * i / 7) + rng.uniform(-0.1, 0.1)
                r = rr * rad_scale * rng.uniform(0.88, 1.12)
                rv.append(bm.verts.new((cx + r * math.cos(a), cy + r * math.sin(a), rz * height_scale)))
            rvert.append(rv)
        for ri in range(len(rvert) - 1):
            r0, r1 = rvert[ri], rvert[ri + 1]
            for i in range(7):
                ni = (i + 1) % 7
                f = bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))
                f.material_index = 1

        whorls = [
            (1.4, 8, 2.95, 1.95, -0.72),
            (2.2, 8, 2.70, 1.82, -0.66),
            (3.0, 7, 2.42, 1.65, -0.60),
            (3.8, 7, 2.12, 1.48, -0.52),
            (4.7, 6, 1.80, 1.28, -0.44),
            (5.6, 6, 1.45, 1.08, -0.35),
            (6.5, 5, 1.08, 0.85, -0.26),
            (7.4, 5, 0.72, 0.62, -0.16),
        ]
        for wi, (zb, cnt, mlen, mw, drp) in enumerate(whorls):
            a0 = wi * 0.75 + rng.uniform(-0.2, 0.2)
            for k in range(cnt):
                yaw = a0 + (2 * math.pi * k / cnt) + rng.uniform(-0.22, 0.22)
                origin = Vector((cx, cy, (zb + rng.uniform(-0.15, 0.15)) * height_scale))
                length = mlen * rad_scale * rng.uniform(0.85, 1.15)
                width = mw * rad_scale * rng.uniform(0.88, 1.14)
                droop = drp * height_scale * rng.uniform(0.8, 1.2)

                cos_y, sin_y = math.cos(yaw), math.sin(yaw)
                fwd = Vector((cos_y, sin_y, 0.0))
                side = Vector((-sin_y, cos_y, 0.0))
                up = Vector((0.0, 0.0, 1.0))

                p0 = origin + fwd * 0.10
                p1 = origin + fwd * (length * 0.44) + up * (droop * 0.35)
                p2 = origin + fwd * (length * 0.80) + up * (droop * 0.88)
                p3 = origin + fwd * length + up * (droop * 0.78)
                w1, w2, th = width * 0.64, width * 0.48, width * 0.35

                vr = bm.verts.new(p0)
                v1L = bm.verts.new(p1 - side * w1 - up * th * 0.35)
                v1R = bm.verts.new(p1 + side * w1 - up * th * 0.35)
                v1T = bm.verts.new(p1 + up * th * 0.68)
                v1B = bm.verts.new(p1 - up * th * 0.62)
                v2L = bm.verts.new(p2 - side * w2 - up * th * 0.25)
                v2R = bm.verts.new(p2 + side * w2 - up * th * 0.25)
                v2T = bm.verts.new(p2 + up * th * 0.48)
                v2B = bm.verts.new(p2 - up * th * 0.45)
                vt = bm.verts.new(p3)

                snow_on = rng.random() < (0.55 + wi * 0.03)
                mi = 0 if (k + wi) % 2 == 0 else 1
                for fv in [
                    (vr, v1L, v1T), (vr, v1T, v1R), (vr, v1B, v1L), (vr, v1R, v1B),
                    (v1L, v2L, v2T, v1T), (v1T, v2T, v2R, v1R), (v1B, v2B, v2L, v1L), (v1R, v2R, v2B, v1B),
                    (v2L, vt, v2T), (v2T, vt, v2R), (v2B, vt, v2L), (v2R, vt, v2B),
                ]:
                    f = bm.faces.new(fv)
                    upper = (v1T in fv or v2T in fv) and (v1B not in fv and v2B not in fv)
                    f.material_index = 2 if (snow_on and upper) else mi

        top_v = bm.verts.new((cx, cy, 8.9 * height_scale))
        cring = [bm.verts.new((cx + 0.34 * rad_scale * math.cos(a), cy + 0.34 * rad_scale * math.sin(a), 7.9 * height_scale)) for a in [i * math.pi / 3 for i in range(6)]]
        for i in range(6):
            f = bm.faces.new((top_v, cring[i], cring[(i + 1) % 6]))
            f.material_index = 2 if i % 2 == 0 else 0

    populate_tree_crown(-0.25, 0.0, 1.0, 1.0)
    populate_tree_crown(1.35, 0.55, 0.58, 0.62)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(fol_mesh)
    bm.free()

    join_and_export(trunk_main, [trunk_sub, fol_obj], "pine_larch.glb")


if __name__ == "__main__":
    build_base_lodge()
    build_summit_lodge()
    build_resort_chalet()
    build_gondola_pro()
    build_chairlift_pro()
    build_lift_pylon_and_terminal()
    build_altay_fir_cluster()
    print("ALL V10 AAA RESORT ARCHITECTURE, LIFTS & FOREST ASSETS EXPORTED!")
