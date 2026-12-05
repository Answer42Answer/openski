#!/usr/bin/env python3
"""
Blender 5.2 LTS AAA Equipment & Alpine Resort Infrastructure Generator
Generates:
- skis_pro.glb (sculpted twin-tip freeride skis with detailed bindings)
- snowboard_pro.glb (sculpted directional camber powder snowboard with highback bindings)
- ski_pole.glb (ergonomic carbon freeride ski pole)
- freeride_pack.glb (sculpted backcountry avalanche airbag backpack)
- lift_terminal.glb (Doppelmayr alpine gondola terminal station with bullwheel portal)
- gondola_pro.glb (heroic-scale 8-seat panoramic alpine gondola cabin)
- chairlift_pro.glb (4-seat detachable hooded alpine chairlift)
- snow_cannon.glb (TechnoAlpin fan snowmaker gun)
"""

import os
import math
import bpy
import bmesh

OUT_DIR = "/Users/yim/Documents/VibeProject/雪场模拟/public/models"
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color, roughness=0.5, metallic=0.0, coat=0.0, emission=None, emission_strength=0.0):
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
    return mat


def set_smooth(obj):
    if obj.type != 'MESH':
        return
    for p in obj.data.polygons:
        p.use_smooth = True


def add_bevel(obj, width=0.012, segments=2):
    mod = obj.modifiers.new(name="Bevel", type='BEVEL')
    mod.width = width
    mod.segments = segments


def create_box(name, size, loc=(0, 0, 0), rot=(0, 0, 0), mat=None, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel > 0:
        add_bevel(obj, bevel, 2)
    if mat:
        obj.data.materials.append(mat)
    set_smooth(obj)
    return obj


def create_cylinder(name, radius, depth, loc=(0, 0, 0), rot=(0, 0, 0), verts=16, mat=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    if mat:
        obj.data.materials.append(mat)
    set_smooth(obj)
    return obj


def join_into(target, extras):
    for o in [target] + extras:
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        for m in list(o.modifiers):
            bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.ops.object.select_all(action='DESELECT')
    for o in [target] + extras:
        o.select_set(True)
    bpy.context.view_layer.objects.active = target
    bpy.ops.object.join()
    return target


def export_glb(filename):
    path = os.path.join(OUT_DIR, filename)
    bpy.ops.object.select_all(action='SELECT')
    for obj in list(bpy.context.scene.objects):
        if obj.type == 'MESH' and obj.modifiers:
            bpy.context.view_layer.objects.active = obj
            for m in list(obj.modifiers):
                bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format='GLB',
        export_normals=True,
        export_materials='EXPORT',
    )
    print(f"Exported {filename} ({os.path.getsize(path)/1024:.1f} KB)")


def build_single_ski_mesh(name, m_carbon, m_red, m_steel):
    """Single twin-tip freeride ski facing +Y in Blender (-> -Z in Three.js)."""
    mesh = bpy.data.meshes.new(name)
    ski_obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(ski_obj)
    bm = bmesh.new()
    n_len = 28
    ski_len = 1.84
    prev_ring = None
    for i in range(n_len + 1):
        t = i / n_len
        y = (t - 0.45) * ski_len
        w = 0.056 + 0.020 * ((t - 0.5) * 2.0) ** 2
        if t > 0.90:
            w *= math.cos(((t - 0.90) / 0.10) * math.pi * 0.46)
        if t < 0.06:
            w *= math.cos(((0.06 - t) / 0.06) * math.pi * 0.46)
        z_base = 0.0
        if t > 0.80:
            z_base = 0.125 * (((t - 0.80) / 0.20) ** 2.2)
        elif t < 0.10:
            z_base = 0.055 * (((0.10 - t) / 0.10) ** 2.0)
        thick = 0.019 * (1.0 - 0.42 * abs(t - 0.5) * 2.0)
        ring = [
            bm.verts.new((-w, y, z_base)),
            bm.verts.new((w, y, z_base)),
            bm.verts.new((w * 0.88, y, z_base + thick)),
            bm.verts.new((-w * 0.88, y, z_base + thick)),
        ]
        if prev_ring is not None:
            for k in range(4):
                kn = (k + 1) % 4
                bm.faces.new((prev_ring[k], prev_ring[kn], ring[kn], ring[k]))
        prev_ring = ring
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    ski_obj.data.materials.append(m_carbon)
    set_smooth(ski_obj)

    toe = create_box("toe", (0.082, 0.11, 0.044), loc=(0, 0.16, 0.032), mat=m_steel, bevel=0.008)
    heel = create_box("heel", (0.082, 0.12, 0.058), loc=(0, -0.16, 0.038), mat=m_red, bevel=0.008)
    plate = create_box("plate", (0.072, 0.44, 0.014), loc=(0, 0.0, 0.022), mat=m_steel, bevel=0.003)
    graphic = create_box("stripe", (0.052, 0.92, 0.005), loc=(0, 0.22, 0.021), mat=m_red)
    return join_into(ski_obj, [toe, heel, plate, graphic])


def build_skis_pro():
    clear_scene()
    m_carbon = make_mat("SkiCarbon", (0.06, 0.07, 0.09), roughness=0.22, metallic=0.30, coat=0.75)
    m_red = make_mat("SkiSignalRed", (0.85, 0.10, 0.07), roughness=0.26, coat=0.8)
    m_steel = make_mat("BindingSteel", (0.76, 0.78, 0.82), roughness=0.25, metallic=0.88)

    ski_l = build_single_ski_mesh("ski_L", m_carbon, m_red, m_steel)
    ski_l.location = (-0.13, 0, 0.01)
    ski_r = build_single_ski_mesh("ski_R", m_carbon, m_red, m_steel)
    ski_r.location = (0.13, 0, 0.01)
    export_glb("skis_pro.glb")


def build_snowboard_pro():
    clear_scene()
    m_carbon = make_mat("BoardCarbon", (0.07, 0.08, 0.10), roughness=0.20, metallic=0.25, coat=0.85)
    m_white = make_mat("BoardWhite", (0.90, 0.92, 0.94), roughness=0.24, coat=0.8)
    m_accent = make_mat("BoardRed", (0.88, 0.16, 0.08), roughness=0.26, coat=0.7)
    m_bind = make_mat("BindingDark", (0.08, 0.09, 0.11), roughness=0.45, metallic=0.2)

    mesh = bpy.data.meshes.new("board")
    obj = bpy.data.objects.new("board", mesh)
    bpy.context.collection.objects.link(obj)
    bm = bmesh.new()
    n_len = 32
    b_len = 1.66
    prev_ring = None
    for i in range(n_len + 1):
        t = i / n_len
        y = (t - 0.48) * b_len
        if t > 0.83:
            u = (t - 0.83) / 0.17
            w = 0.155 * math.sqrt(max(0.02, 1.0 - u * u))
        elif t < 0.15:
            u = (0.15 - t) / 0.15
            w = 0.148 * math.sqrt(max(0.02, 1.0 - u * u))
        else:
            u = (t - 0.5) * 2.0
            w = 0.132 + 0.023 * (u * u)
        z_base = 0.0
        if t > 0.81:
            z_base = 0.105 * (((t - 0.81) / 0.19) ** 2.1)
        elif t < 0.16:
            z_base = 0.075 * (((0.16 - t) / 0.16) ** 2.1)
        thick = 0.017
        ring = [
            bm.verts.new((-w, y, z_base)),
            bm.verts.new((w, y, z_base)),
            bm.verts.new((w * 0.93, y, z_base + thick)),
            bm.verts.new((-w * 0.93, y, z_base + thick)),
        ]
        if prev_ring is not None:
            for k in range(4):
                kn = (k + 1) % 4
                bm.faces.new((prev_ring[k], prev_ring[kn], ring[kn], ring[k]))
        prev_ring = ring
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj.data.materials.append(m_carbon)
    set_smooth(obj)

    stripe_w = create_box("sw", (0.21, 0.98, 0.005), loc=(0, 0.06, 0.019), mat=m_white)
    stripe_r = create_box("sr", (0.06, 1.08, 0.006), loc=(0.04, 0.10, 0.020), mat=m_accent)
    bf_base = create_box("bfb", (0.14, 0.27, 0.026), loc=(0, 0.27, 0.028), rot=(0, 0, math.radians(-74)), mat=m_bind, bevel=0.006)
    bf_hb = create_box("bfh", (0.13, 0.026, 0.19), loc=(-0.10, 0.24, 0.12), rot=(0, -0.16, math.radians(-74)), mat=m_accent, bevel=0.008)
    bb_base = create_box("bbb", (0.14, 0.27, 0.026), loc=(0, -0.27, 0.028), rot=(0, 0, math.radians(-102)), mat=m_bind, bevel=0.006)
    bb_hb = create_box("bbh", (0.13, 0.026, 0.19), loc=(-0.10, -0.29, 0.12), rot=(0, -0.16, math.radians(-102)), mat=m_accent, bevel=0.008)
    join_into(obj, [stripe_w, stripe_r, bf_base, bf_hb, bb_base, bb_hb])
    export_glb("snowboard_pro.glb")


def build_ski_pole():
    clear_scene()
    m_carbon = make_mat("PoleCarbon", (0.06, 0.06, 0.07), roughness=0.25, metallic=0.4)
    m_grip = make_mat("PoleGrip", (0.09, 0.09, 0.10), roughness=0.65)
    m_red = make_mat("PoleAccent", (0.85, 0.12, 0.08), roughness=0.35)
    m_metal = make_mat("PoleTip", (0.80, 0.82, 0.85), roughness=0.2, metallic=0.9)

    # Origin at palm grip (0,0,0), extends down -Z in Blender (-Y in Three.js)
    grip = create_cylinder("grip", 0.019, 0.15, loc=(0, 0, 0.0), verts=14, mat=m_grip)
    collar = create_cylinder("collar", 0.021, 0.03, loc=(0, 0, -0.08), verts=14, mat=m_red)
    shaft = create_cylinder("shaft", 0.009, 1.15, loc=(0, 0, -0.58), verts=12, mat=m_carbon)
    basket = create_cylinder("basket", 0.055, 0.014, loc=(0, 0, -1.07), verts=16, mat=m_grip)
    tip = create_cylinder("tip", 0.0055, 0.08, loc=(0, 0, -1.14), verts=8, mat=m_metal)
    join_into(grip, [collar, shaft, basket, tip])
    export_glb("ski_pole.glb")


def build_freeride_pack():
    clear_scene()
    m_pack = make_mat("PackCordura", (0.07, 0.08, 0.10), roughness=0.68)
    m_trim = make_mat("PackTrim", (0.14, 0.16, 0.19), roughness=0.55)
    m_red = make_mat("RescueRed", (0.88, 0.14, 0.08), roughness=0.38)
    m_metal = make_mat("Buckle", (0.75, 0.78, 0.82), roughness=0.3, metallic=0.85)

    body = create_box("pack_body", (0.28, 0.14, 0.44), loc=(0, 0, 0), mat=m_pack, bevel=0.045)
    pocket = create_box("pocket", (0.24, 0.05, 0.28), loc=(0, -0.075, -0.04), mat=m_trim, bevel=0.025)
    red_pull = create_box("rescue", (0.21, 0.02, 0.038), loc=(0, -0.102, 0.11), mat=m_red, bevel=0.008)
    buckle_l = create_box("bl", (0.04, 0.025, 0.035), loc=(-0.10, -0.085, -0.08), mat=m_metal, bevel=0.005)
    buckle_r = create_box("br", (0.04, 0.025, 0.035), loc=(0.10, -0.085, -0.08), mat=m_metal, bevel=0.005)
    join_into(body, [pocket, red_pull, buckle_l, buckle_r])
    export_glb("freeride_pack.glb")


def build_gondola_pro():
    """Heroic-visibility Doppelmayr Omega V 8-seat panoramic alpine gondola cabin."""
    clear_scene()
    m_red = make_mat("GondolaCrimson", (0.82, 0.07, 0.07), roughness=0.20, metallic=0.35, coat=0.90)
    m_dark = make_mat("GondolaObsidian", (0.07, 0.08, 0.10), roughness=0.35, metallic=0.60)
    m_glass = make_mat("GondolaGlass", (0.05, 0.10, 0.16), roughness=0.04, metallic=0.92, coat=1.0)
    m_steel = make_mat("Steel", (0.74, 0.78, 0.82), roughness=0.25, metallic=0.92)
    m_warm = make_mat("InteriorGlow", (1.0, 0.84, 0.56), roughness=0.2, emission=(1.0, 0.76, 0.40), emission_strength=2.2)

    # Origin (0,0,0) = cable grip clamp; cabin hangs below (-Z)
    grip = create_box("grip", (0.42, 0.82, 0.34), loc=(0, 0, 0), mat=m_steel, bevel=0.04)
    arm_v = create_cylinder("arm_v", 0.095, 2.7, loc=(0, 0, -1.35), verts=12, mat=m_steel)
    arm_top = create_box("arm_top", (0.24, 1.45, 0.18), loc=(0, 0, -2.65), mat=m_dark, bevel=0.03)

    # Heroic sculpted 8-seat cabin shell (2.9m W x 3.4m L x 2.7m H)
    body_low = create_box("body_low", (2.95, 3.45, 1.25), loc=(0, 0, -5.05), mat=m_red, bevel=0.24)
    body_stripe = create_box("stripe", (3.00, 3.50, 0.16), loc=(0, 0, -4.42), mat=m_dark, bevel=0.04)
    body_glass = create_box("body_glass", (2.82, 3.30, 1.55), loc=(0, 0, -3.78), mat=m_glass, bevel=0.18)
    roof = create_box("roof", (2.88, 3.38, 0.34), loc=(0, 0, -2.92), mat=m_dark, bevel=0.12)
    light = create_box("light", (1.0, 1.4, 0.10), loc=(0, 0, -3.15), mat=m_warm)
    rack_l = create_box("rack_l", (0.24, 1.70, 0.88), loc=(-1.56, 0, -5.00), mat=m_steel, bevel=0.03)
    rack_r = create_box("rack_r", (0.24, 1.70, 0.88), loc=(1.56, 0, -5.00), mat=m_steel, bevel=0.03)
    pillars = []
    for sx in (-1.34, 1.34):
        for sy in (-1.56, 1.56):
            pillars.append(create_cylinder(f"pil_{sx}_{sy}", 0.075, 1.65, loc=(sx, sy, -3.78), verts=8, mat=m_dark))

    join_into(grip, [arm_v, arm_top, body_low, body_stripe, body_glass, roof, light, rack_l, rack_r] + pillars)
    export_glb("gondola_pro.glb")


def build_chairlift_pro():
    """4-seat detachable hooded high-speed alpine chairlift."""
    clear_scene()
    m_steel = make_mat("ChairSteel", (0.22, 0.25, 0.29), roughness=0.32, metallic=0.86)
    m_pad = make_mat("ChairPad", (0.07, 0.08, 0.10), roughness=0.65)
    m_hood = make_mat("BubbleHood", (0.94, 0.42, 0.06), roughness=0.08, metallic=0.35, coat=1.0)

    grip = create_box("grip", (0.32, 0.62, 0.26), loc=(0, 0, 0), mat=m_steel, bevel=0.03)
    hanger = create_cylinder("hanger", 0.065, 3.1, loc=(0, 0, -1.55), verts=10, mat=m_steel)
    bar = create_box("bar", (2.95, 0.12, 0.12), loc=(0, -0.45, -3.10), mat=m_steel, bevel=0.02)
    seat = create_box("seat", (2.95, 0.72, 0.15), loc=(0, 0.0, -3.80), mat=m_pad, bevel=0.04)
    back = create_box("back", (2.95, 0.15, 0.72), loc=(0, -0.38, -3.40), mat=m_hood, bevel=0.04)
    hood_top = create_box("hood", (2.98, 1.05, 0.16), loc=(0, 0.06, -2.92), rot=(0.24, 0, 0), mat=m_hood, bevel=0.06)
    foot = create_box("foot", (2.45, 0.08, 0.06), loc=(0, 0.48, -4.45), mat=m_steel, bevel=0.015)

    join_into(grip, [hanger, bar, seat, back, hood_top, foot])
    export_glb("chairlift_pro.glb")


def build_lift_terminal():
    """Iconic Doppelmayr Gondola Summit/Base Terminal Station with bullwheel portal."""
    clear_scene()
    m_conc = make_mat("TermConcrete", (0.34, 0.36, 0.39), roughness=0.88)
    m_steel = make_mat("TermSteel", (0.14, 0.16, 0.20), roughness=0.35, metallic=0.78)
    m_red = make_mat("TermAccent", (0.82, 0.10, 0.08), roughness=0.32, coat=0.6)
    m_yellow = make_mat("BullwheelYellow", (0.94, 0.70, 0.05), roughness=0.36, metallic=0.35)
    m_snow = make_mat("TermSnow", (0.86, 0.90, 0.94), roughness=0.52)
    m_glow = make_mat("TermGlow", (1.0, 0.82, 0.50), roughness=0.1, emission=(1.0, 0.76, 0.38), emission_strength=2.5)

    # Concrete deck foundation (extends down -6m to embed cleanly on slopes)
    base = create_box("base", (12.0, 22.0, 10.0), loc=(0, 0, -2.5), mat=m_conc, bevel=0.12)
    # Four corner support columns holding the curved overhead machinery housing (at z=12..15m matching cable!)
    cols = []
    for sx in (-4.8, 4.8):
        for sy in (-8.5, 8.5):
            cols.append(create_box(f"col_{sx}_{sy}", (0.95, 0.95, 11.0), loc=(sx, sy, 7.5), mat=m_steel, bevel=0.06))
    # Overhead modern curved Doppelmayr canopy housing around bullwheel
    housing = create_box("housing", (11.2, 22.5, 4.2), loc=(0, 0, 14.5), mat=m_steel, bevel=0.45)
    accent_band = create_box("band", (11.4, 22.7, 0.65), loc=(0, 0, 12.8), mat=m_red, bevel=0.06)
    roof_snow = create_box("rsnow", (10.6, 21.8, 0.55), loc=(0, 0, 16.75), mat=m_snow, bevel=0.22)
    # Huge visible yellow bullwheel pulley underneath canopy
    wheel = create_cylinder("bullwheel", 3.3, 0.55, loc=(0, 4.5, 13.5), verts=24, mat=m_yellow)
    # Operator glass control booth with warm interior glow
    booth = create_box("booth", (3.2, 5.5, 3.4), loc=(4.2, -4.5, 4.2), mat=m_glow, bevel=0.08)

    join_into(base, cols + [housing, accent_band, roof_snow, wheel, booth])
    export_glb("lift_terminal.glb")


def build_snow_cannon():
    """TechnoAlpin yellow fan snowmaker gun on tripod pedestal."""
    clear_scene()
    m_yellow = make_mat("CannonYellow", (0.96, 0.74, 0.04), roughness=0.30, metallic=0.25, coat=0.6)
    m_steel = make_mat("CannonSteel", (0.20, 0.22, 0.25), roughness=0.40, metallic=0.80)
    m_ring = make_mat("NozzleRing", (0.82, 0.85, 0.88), roughness=0.22, metallic=0.92)

    base = create_cylinder("pedestal", 0.35, 3.4, loc=(0, 0, 1.3), verts=10, mat=m_steel)
    barrel = create_cylinder("barrel", 0.52, 1.55, loc=(0, 0.2, 3.35), rot=(math.radians(65), 0, 0), verts=16, mat=m_yellow)
    nozzle = create_cylinder("nozzle", 0.56, 0.16, loc=(0, 0.92, 3.68), rot=(math.radians(65), 0, 0), verts=16, mat=m_ring)
    join_into(base, [barrel, nozzle])
    export_glb("snow_cannon.glb")


if __name__ == "__main__":
    build_skis_pro()
    build_snowboard_pro()
    build_ski_pole()
    build_freeride_pack()
    build_gondola_pro()
    build_chairlift_pro()
    build_lift_terminal()
    build_snow_cannon()
    print("ALL AAA EQUIPMENT & INFRASTRUCTURE ASSETS EXPORTED!")
