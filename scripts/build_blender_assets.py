#!/usr/bin/env python3
"""
Blender 5.2 LTS Headless AAA Asset Generator for Jiangjunshan Ski Simulator
Generates clean, articulated, PBR-shaded GLB assets:
- skier.glb (articulated alpine freeride skier + twin-tip skis + carbon poles)
- snowboarder.glb (articulated freeride snowboarder + powder board + bindings)
- gondola.glb (Doppelmayr-style panoramic 8-seat gondola cabin)
- chairlift.glb (4-seat detachable alpine chairlift)
- lift_pylon.glb (galvanized steel lift tower with sheave batteries)
- summit_lodge.glb (Guangmingding 1325m Sunset Cafe & Observation Deck)
- base_lodge.glb (Jiangjunshan Base Resort Lodge)
- pine_tree.glb (snow-laden Siberian alpine spruce for GPU instancing)
"""

import os
import math
import bpy
import bmesh
from mathutils import Vector, Euler, Matrix

OUT_DIR = "/Users/yim/Documents/VibeProject/雪场模拟/public/models"
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color, roughness=0.5, metallic=0.0, coat=0.0, emission=None, emission_strength=0.0, alpha=1.0):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = coat
        if emission is not None and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
            bsdf.inputs["Emission Strength"].default_value = emission_strength
        if alpha < 0.999 and "Alpha" in bsdf.inputs:
            bsdf.inputs["Alpha"].default_value = alpha
    return mat


def set_smooth(obj):
    if obj.type != 'MESH':
        return
    for p in obj.data.polygons:
        p.use_smooth = True


def add_subsurf(obj, levels=1):
    mod = obj.modifiers.new(name="Subsurf", type='SUBSURF')
    mod.levels = levels
    mod.render_levels = levels


def add_bevel(obj, width=0.015, segments=2):
    mod = obj.modifiers.new(name="Bevel", type='BEVEL')
    mod.width = width
    mod.segments = segments


def create_capsule(name, length, r_top, r_bot, mat, segments=14):
    """Create a tapered rounded limb/capsule extending along -Z from origin (0,0,0) down to (0,0,-length)."""
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bm = bmesh.new()

    rings = 7
    verts_rings = []
    for i in range(rings + 1):
        t = i / rings
        # Smooth organic snow-suit sleeve/pant profile with full seamless joint overlap
        z = 0.03 - t * (length + 0.05)
        if t < 0.14:
            k = math.sin((t / 0.14) * math.pi * 0.5)
            r = r_top * (0.76 + 0.24 * k)
        elif t > 0.86:
            k = math.sin(((1.0 - t) / 0.14) * math.pi * 0.5)
            r = r_bot * (0.76 + 0.24 * k)
        else:
            u = (t - 0.14) / 0.72
            r = r_top * (1 - u) + r_bot * u
            r *= 1.0 + 0.09 * math.sin(u * math.pi)
        ring = []
        for s in range(segments):
            ang = 2.0 * math.pi * s / segments
            v = bm.verts.new((r * math.cos(ang), r * math.sin(ang) * 0.94, z))
            ring.append(v)
        verts_rings.append(ring)

    for i in range(rings):
        for s in range(segments):
            sn = (s + 1) % segments
            bm.faces.new((verts_rings[i][s], verts_rings[i][sn], verts_rings[i + 1][sn], verts_rings[i + 1][s]))
    # caps
    top_c = bm.verts.new((0, 0, r_top * 0.35))
    bot_c = bm.verts.new((0, 0, -length - r_bot * 0.35))
    for s in range(segments):
        sn = (s + 1) % segments
        bm.faces.new((top_c, verts_rings[0][sn], verts_rings[0][s]))
        bm.faces.new((bot_c, verts_rings[-1][s], verts_rings[-1][sn]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj.data.materials.append(mat)
    set_smooth(obj)
    return obj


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


def create_uv_sphere(name, radius, loc=(0, 0, 0), scale=(1, 1, 1), segs=20, rings=12, mat=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=radius, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(scale=True)
    if mat:
        obj.data.materials.append(mat)
    set_smooth(obj)
    return obj


def join_into(target, extras):
    """Apply modifiers on extras and join them into target, preserving target's origin."""
    bpy.ops.object.select_all(action='DESELECT')
    for o in [target] + extras:
        o.select_set(True)
    bpy.context.view_layer.objects.active = target
    # Apply modifiers first
    for o in [target] + extras:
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
    # Apply all remaining modifiers before export
    for obj in list(bpy.context.scene.objects):
        if obj.type == 'MESH' and obj.modifiers:
            bpy.context.view_layer.objects.active = obj
            for m in list(obj.modifiers):
                bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format='GLB',
        export_apply=False,
        export_normals=True,
        export_materials='EXPORT',
    )
    kb = os.path.getsize(path) / 1024.0
    print(f"Exported {filename} ({kb:.1f} KB)")


def build_character(mode="skier"):
    """
    Build articulated AAA alpine character facing +Y in Blender (-> -Z forward in Three.js).
    Root origin is at snow contact point (0, 0, 0).
    """
    clear_scene()

    if mode == "skier":
        m_jacket = make_mat("Jacket", (0.76, 0.05, 0.03), roughness=0.48, coat=0.22)  # Deep Arc'teryx alpine crimson Gore-Tex
        m_jacket_dark = make_mat("JacketDark", (0.04, 0.05, 0.07), roughness=0.52)
        m_pants = make_mat("Pants", (0.05, 0.06, 0.09), roughness=0.58)
        m_helmet = make_mat("Helmet", (0.04, 0.05, 0.07), roughness=0.18, coat=0.75)
        m_goggle = make_mat("GoggleLens", (1.0, 0.48, 0.04), roughness=0.04, metallic=0.95, coat=1.0)
        m_accent = make_mat("Accent", (1.0, 0.72, 0.08), roughness=0.30, metallic=0.25)
    else:
        m_jacket = make_mat("Jacket", (0.02, 0.34, 0.56), roughness=0.48, coat=0.22)  # Deep glacier cobalt-teal freeride parka
        m_jacket_dark = make_mat("JacketDark", (0.05, 0.06, 0.08), roughness=0.52)
        m_pants = make_mat("Pants", (0.08, 0.09, 0.11), roughness=0.60)
        m_helmet = make_mat("Helmet", (0.88, 0.90, 0.94), roughness=0.18, coat=0.75)
        m_goggle = make_mat("GoggleLens", (0.14, 0.52, 1.0), roughness=0.04, metallic=0.95, coat=1.0)
        m_accent = make_mat("Accent", (0.98, 0.38, 0.04), roughness=0.30, metallic=0.25)

    m_glove = make_mat("Glove", (0.08, 0.08, 0.09), roughness=0.45)
    m_boot = make_mat("Boot", (0.07, 0.08, 0.10), roughness=0.32, metallic=0.15, coat=0.4)
    m_skin = make_mat("Balaclava", (0.12, 0.13, 0.16), roughness=0.80)
    m_pack = make_mat("Backpack", (0.08, 0.09, 0.11), roughness=0.62)
    m_metal = make_mat("Metal", (0.78, 0.80, 0.84), roughness=0.25, metallic=0.90)
    m_carbon = make_mat("Carbon", (0.06, 0.06, 0.07), roughness=0.28, metallic=0.35, coat=0.5)

    # Root empty at snow level
    root = bpy.data.objects.new("CharacterRoot", None)
    bpy.context.collection.objects.link(root)

    # Hips/Pelvis at z = 0.96m
    hips = create_uv_sphere("hips", 0.155, loc=(0, 0, 0.96), scale=(1.12, 0.85, 0.72), segs=18, rings=10, mat=m_pants)
    hips.parent = root
    hips.location = (0, 0, 0.96)
    # Re-center geometry at origin of hips
    bpy.ops.object.select_all(action='DESELECT')
    hips.select_set(True)
    bpy.context.view_layer.objects.active = hips
    bpy.ops.object.origin_set(type='ORIGIN_GEOMETRY', center='BOUNDS')
    hips.location = (0, 0, 0.96)

    # Torso (origin at waist z=0.05 above hips)
    torso = bpy.data.objects.new("torso", None)
    bpy.context.collection.objects.link(torso)
    torso.parent = hips
    torso.location = (0, 0, 0.06)

    # Sculpted hardshell alpine jacket chest + shoulders + longer freeride powder skirt + collar + hood + backpack
    chest_main = create_uv_sphere("chest_main", 0.215, loc=(0, 0.01, 0.24), scale=(1.10, 0.78, 1.38), segs=22, rings=14, mat=m_jacket)
    shoulder_yoke = create_uv_sphere("yoke", 0.23, loc=(0, 0.0, 0.42), scale=(1.22, 0.72, 0.52), segs=20, rings=10, mat=m_jacket_dark)
    hem_skirt = create_cylinder("hem", 0.195, 0.24, loc=(0, 0, -0.02), verts=18, mat=m_jacket)
    collar = create_cylinder("collar", 0.098, 0.10, loc=(0, 0.01, 0.50), verts=16, mat=m_jacket_dark)
    hood = create_uv_sphere("hood", 0.115, loc=(0, -0.10, 0.48), scale=(1.05, 0.85, 0.80), segs=16, rings=10, mat=m_jacket)
    zip_strip = create_box("zip", (0.022, 0.025, 0.46), loc=(0, 0.155, 0.25), mat=m_accent, bevel=0.004)
    # Freeride backpack
    pack_main = create_box("pack", (0.26, 0.13, 0.40), loc=(0, -0.18, 0.27), mat=m_pack, bevel=0.04)
    pack_stripe = create_box("pack_acc", (0.20, 0.02, 0.045), loc=(0, -0.245, 0.36), mat=m_accent, bevel=0.006)
    strap_l = create_box("strap_l", (0.042, 0.18, 0.34), loc=(-0.13, 0.0, 0.30), mat=m_pack, bevel=0.008)
    strap_r = create_box("strap_r", (0.042, 0.18, 0.34), loc=(0.13, 0.0, 0.30), mat=m_pack, bevel=0.008)

    torso_mesh = join_into(chest_main, [shoulder_yoke, hem_skirt, collar, hood, zip_strip, pack_main, pack_stripe, strap_l, strap_r])
    torso_mesh.name = "torso_mesh"
    torso_mesh.parent = torso
    torso_mesh.location = (0, 0, 0)

    # Head (origin at neck z=0.55 above torso)
    head = bpy.data.objects.new("head", None)
    bpy.context.collection.objects.link(head)
    head.parent = torso
    head.location = (0, 0.01, 0.54)

    face = create_uv_sphere("face", 0.096, loc=(0, 0.01, 0.09), scale=(0.92, 1.0, 1.12), segs=18, rings=12, mat=m_skin)
    helmet = create_uv_sphere("helmet", 0.118, loc=(0, -0.008, 0.115), scale=(1.02, 1.12, 1.04), segs=22, rings=14, mat=m_helmet)
    helmet_brim = create_box("brim", (0.16, 0.08, 0.022), loc=(0, 0.095, 0.155), rot=(0.22, 0, 0), mat=m_helmet, bevel=0.008)
    # Sculpted curved mirrored ski goggles
    goggle_frame = create_uv_sphere("g_frame", 0.105, loc=(0, 0.055, 0.105), scale=(1.08, 0.62, 0.44), segs=20, rings=10, mat=m_jacket_dark)
    goggle_lens = create_uv_sphere("g_lens", 0.102, loc=(0, 0.068, 0.105), scale=(1.02, 0.56, 0.37), segs=22, rings=12, mat=m_goggle)
    goggle_strap = create_cylinder("g_strap", 0.116, 0.038, loc=(0, -0.01, 0.108), verts=22, mat=m_accent)
    head_mesh = join_into(helmet, [face, helmet_brim, goggle_frame, goggle_lens, goggle_strap])
    head_mesh.name = "head_mesh"
    head_mesh.parent = head
    head_mesh.location = (0, 0, 0)

    # Arms (Left & Right)
    for side, sx in (("L", -1.0), ("R", 1.0)):
        arm = bpy.data.objects.new(f"arm_{side}", None)
        bpy.context.collection.objects.link(arm)
        arm.parent = torso
        arm.location = (sx * 0.23, 0.0, 0.43)

        upper = create_capsule(f"upper_arm_{side}", 0.29, 0.068, 0.056, m_jacket)
        upper.parent = arm
        upper.location = (0, 0, 0)

        forearm = bpy.data.objects.new(f"forearm_{side}", None)
        bpy.context.collection.objects.link(forearm)
        forearm.parent = arm
        forearm.location = (0, 0, -0.29)

        lower = create_capsule(f"lower_arm_{side}", 0.26, 0.055, 0.044, m_jacket_dark)
        glove = create_uv_sphere(f"glove_{side}", 0.052, loc=(0, 0.01, -0.28), scale=(0.95, 1.25, 1.15), segs=14, rings=10, mat=m_glove)
        f_mesh = join_into(lower, [glove])
        f_mesh.name = f"forearm_mesh_{side}"
        f_mesh.parent = forearm
        f_mesh.location = (0, 0, 0)

        if mode == "skier":
            # Carbon ski pole attached to hand
            pole = bpy.data.objects.new(f"pole_{side}", None)
            bpy.context.collection.objects.link(pole)
            pole.parent = forearm
            pole.location = (0, 0.02, -0.29)
            grip = create_cylinder(f"pole_grip_{side}", 0.017, 0.14, loc=(0, 0, 0.0), verts=12, mat=m_accent)
            shaft = create_cylinder(f"pole_shaft_{side}", 0.0085, 1.12, loc=(0, 0, -0.56), verts=10, mat=m_carbon)
            basket = create_cylinder(f"pole_basket_{side}", 0.048, 0.012, loc=(0, 0, -1.04), verts=14, mat=m_glove)
            tip = create_cylinder(f"pole_tip_{side}", 0.005, 0.07, loc=(0, 0, -1.11), verts=8, mat=m_metal)
            p_mesh = join_into(grip, [shaft, basket, tip])
            p_mesh.name = f"pole_mesh_{side}"
            p_mesh.parent = pole
            p_mesh.location = (0, 0, 0)

    # Legs (Left & Right)
    for side, sx in (("L", -1.0), ("R", 1.0)):
        thigh = bpy.data.objects.new(f"thigh_{side}", None)
        bpy.context.collection.objects.link(thigh)
        thigh.parent = hips
        thigh.location = (sx * 0.115, 0, -0.04)

        th_mesh = create_capsule(f"thigh_mesh_{side}", 0.43, 0.095, 0.076, m_pants)
        th_mesh.parent = thigh
        th_mesh.location = (0, 0, 0)

        shin = bpy.data.objects.new(f"shin_{side}", None)
        bpy.context.collection.objects.link(shin)
        shin.parent = thigh
        shin.location = (0, 0, -0.43)

        sh_mesh = create_capsule(f"shin_mesh_{side}", 0.39, 0.074, 0.064, m_pants)
        # Hard-shell ski/snowboard boot
        boot_cuff = create_cylinder(f"boot_cuff_{side}", 0.068, 0.16, loc=(0, 0.01, -0.36), verts=14, mat=m_boot)
        boot_foot = create_box(f"boot_foot_{side}", (0.11, 0.28, 0.105), loc=(0, 0.075, -0.44), mat=m_boot, bevel=0.028)
        buckle = create_box(f"buckle_{side}", (0.12, 0.05, 0.025), loc=(0, 0.04, -0.37), mat=m_accent, bevel=0.005)
        s_joined = join_into(sh_mesh, [boot_cuff, boot_foot, buckle])
        s_joined.name = f"shin_joined_{side}"
        s_joined.parent = shin
        s_joined.location = (0, 0, 0)

    # Equipment: Twin-Tip Skis OR Directional Freeride Snowboard
    if mode == "skier":
        for side, sx in (("L", -1.0), ("R", 1.0)):
            ski_root = bpy.data.objects.new(f"ski_{side}", None)
            bpy.context.collection.objects.link(ski_root)
            ski_root.parent = root
            ski_root.location = (sx * 0.14, 0, 0.015)

            # Build sculpted twin-tip ski with curved rocker tip & tail
            mesh = bpy.data.meshes.new(f"ski_mesh_{side}")
            ski_obj = bpy.data.objects.new(f"ski_geo_{side}", mesh)
            bpy.context.collection.objects.link(ski_obj)
            bm = bmesh.new()
            n_len = 24
            ski_len = 1.78
            prev_ring = None
            for i in range(n_len + 1):
                t = i / n_len
                y = (t - 0.46) * ski_len  # extends forward +Y
                # Hourglass sidecut width (wider at tip/tail, narrow waist)
                w = 0.054 + 0.016 * ((t - 0.5) * 2.0) ** 2
                if t > 0.90:
                    w *= math.cos(((t - 0.90) / 0.10) * math.pi * 0.45)
                if t < 0.06:
                    w *= math.cos(((0.06 - t) / 0.06) * math.pi * 0.45)
                # Tip and tail rocker upward curve
                z_base = 0.0
                if t > 0.82:
                    u = (t - 0.82) / 0.18
                    z_base = 0.11 * (u ** 2.2)
                elif t < 0.10:
                    u = (0.10 - t) / 0.10
                    z_base = 0.045 * (u ** 2.0)
                thick = 0.018 * (1.0 - 0.45 * abs(t - 0.5) * 2.0)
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

            # Binding toe & heel pieces + neon top graphic strip
            bind_toe = create_box(f"btoe_{side}", (0.075, 0.10, 0.042), loc=(0, 0.14, 0.03), mat=m_metal, bevel=0.008)
            bind_heel = create_box(f"bheel_{side}", (0.075, 0.11, 0.052), loc=(0, -0.14, 0.035), mat=m_accent, bevel=0.008)
            stripe = create_box(f"sstripe_{side}", (0.055, 0.95, 0.005), loc=(0, 0.18, 0.020), mat=m_accent)
            s_final = join_into(ski_obj, [bind_toe, bind_heel, stripe])
            s_final.parent = ski_root
            s_final.location = (0, 0, 0)
    else:
        # Sculpted directional freeride snowboard
        board_root = bpy.data.objects.new("board", None)
        bpy.context.collection.objects.link(board_root)
        board_root.parent = root
        board_root.location = (0, 0, 0.015)

        mesh = bpy.data.meshes.new("board_mesh")
        board_obj = bpy.data.objects.new("board_geo", mesh)
        bpy.context.collection.objects.link(board_obj)
        bm = bmesh.new()
        n_len = 28
        b_len = 1.62
        prev_ring = None
        for i in range(n_len + 1):
            t = i / n_len
            y = (t - 0.48) * b_len
            # Rounded nose & tail + sidecut waist
            if t > 0.84:
                u = (t - 0.84) / 0.16
                w = 0.148 * math.sqrt(max(0.02, 1.0 - u * u))
            elif t < 0.14:
                u = (0.14 - t) / 0.14
                w = 0.142 * math.sqrt(max(0.02, 1.0 - u * u))
            else:
                u = (t - 0.5) * 2.0
                w = 0.128 + 0.020 * (u * u)
            z_base = 0.0
            if t > 0.82:
                z_base = 0.095 * (((t - 0.82) / 0.18) ** 2.1)
            elif t < 0.16:
                z_base = 0.070 * (((0.16 - t) / 0.16) ** 2.1)
            thick = 0.016
            ring = [
                bm.verts.new((-w, y, z_base)),
                bm.verts.new((w, y, z_base)),
                bm.verts.new((w * 0.94, y, z_base + thick)),
                bm.verts.new((-w * 0.94, y, z_base + thick)),
            ]
            if prev_ring is not None:
                for k in range(4):
                    kn = (k + 1) % 4
                    bm.faces.new((prev_ring[k], prev_ring[kn], ring[kn], ring[k]))
            prev_ring = ring
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(mesh)
        bm.free()
        board_obj.data.materials.append(m_carbon)
        set_smooth(board_obj)

        # Top-sheet graphic + angled duck-stance highback bindings
        graphic = create_box("b_graphic", (0.18, 0.92, 0.005), loc=(0, 0.06, 0.019), mat=m_accent)
        b_front_base = create_box("bf_base", (0.13, 0.25, 0.025), loc=(0, 0.28, 0.028), rot=(0, 0, math.radians(-72)), mat=m_boot, bevel=0.006)
        b_front_hb = create_box("bf_hb", (0.12, 0.025, 0.17), loc=(-0.10, 0.25, 0.11), rot=(0, -0.15, math.radians(-72)), mat=m_accent, bevel=0.008)
        b_back_base = create_box("bb_base", (0.13, 0.25, 0.025), loc=(0, -0.28, 0.028), rot=(0, 0, math.radians(-102)), mat=m_boot, bevel=0.006)
        b_back_hb = create_box("bb_hb", (0.12, 0.025, 0.17), loc=(-0.10, -0.30, 0.11), rot=(0, -0.15, math.radians(-102)), mat=m_accent, bevel=0.008)

        b_final = join_into(board_obj, [graphic, b_front_base, b_front_hb, b_back_base, b_back_hb])
        b_final.parent = board_root
        b_final.location = (0, 0, 0)

    export_glb(f"{mode}.glb")


def build_gondola():
    clear_scene()
    m_red = make_mat("GondolaRed", (0.78, 0.09, 0.09), roughness=0.22, metallic=0.35, coat=0.85)
    m_dark = make_mat("GondolaDark", (0.09, 0.10, 0.12), roughness=0.38, metallic=0.55)
    m_glass = make_mat("PanoramicGlass", (0.08, 0.14, 0.20), roughness=0.05, metallic=0.88, coat=1.0)
    m_steel = make_mat("Steel", (0.68, 0.72, 0.76), roughness=0.28, metallic=0.92)
    m_warm = make_mat("CabinGlow", (1.0, 0.85, 0.60), roughness=0.3, emission=(1.0, 0.78, 0.45), emission_strength=1.5)

    # Origin (0,0,0) is at the cable grip point! Cabin hangs below (-Z)
    grip = create_box("grip", (0.28, 0.55, 0.22), loc=(0, 0, 0), mat=m_steel, bevel=0.03)
    arm_v = create_cylinder("arm_v", 0.065, 2.1, loc=(0, 0, -1.05), verts=12, mat=m_steel)
    arm_curve = create_box("arm_c", (0.14, 0.95, 0.12), loc=(0, 0, -2.05), mat=m_dark, bevel=0.02)

    # Sculpted curved cabin body (center at z = -3.35)
    body_lower = create_box("body_low", (2.15, 2.55, 0.95), loc=(0, 0, -3.90), mat=m_red, bevel=0.18)
    body_glass = create_box("body_glass", (2.06, 2.44, 1.25), loc=(0, 0, -2.95), mat=m_glass, bevel=0.14)
    roof = create_box("roof", (2.10, 2.48, 0.26), loc=(0, 0, -2.25), mat=m_dark, bevel=0.10)
    # Pillars around glass
    pillars = []
    for sx in (-0.98, 0.98):
        for sy in (-1.15, 1.15):
            pillars.append(create_cylinder(f"pil_{sx}_{sy}", 0.055, 1.35, loc=(sx, sy, -2.95), verts=8, mat=m_dark))
    # Exterior ski racks
    rack_l = create_box("rack_l", (0.18, 1.25, 0.65), loc=(-1.14, 0, -3.85), mat=m_steel, bevel=0.02)
    rack_r = create_box("rack_r", (0.18, 1.25, 0.65), loc=(1.14, 0, -3.85), mat=m_steel, bevel=0.02)
    # Subtle interior warm ceiling light strip
    light_bar = create_box("light", (0.6, 0.8, 0.06), loc=(0, 0, -2.42), mat=m_warm)

    join_into(grip, [arm_v, arm_curve, body_lower, body_glass, roof, rack_l, rack_r, light_bar] + pillars)
    export_glb("gondola.glb")


def build_chairlift():
    clear_scene()
    m_steel = make_mat("LiftSteel", (0.20, 0.22, 0.26), roughness=0.35, metallic=0.85)
    m_pad = make_mat("SeatPad", (0.08, 0.09, 0.11), roughness=0.65)
    m_orange = make_mat("SafetyOrange", (0.92, 0.36, 0.05), roughness=0.30, coat=0.5)

    # Origin at cable grip (0,0,0), chair hangs at z = -2.8m
    grip = create_box("grip", (0.22, 0.42, 0.18), loc=(0, 0, 0), mat=m_steel, bevel=0.02)
    hanger = create_cylinder("hanger", 0.045, 2.55, loc=(0, 0, -1.28), verts=10, mat=m_steel)
    bar_back = create_box("bar_b", (2.15, 0.08, 0.08), loc=(0, -0.35, -2.55), mat=m_steel, bevel=0.015)
    seat = create_box("seat", (2.15, 0.56, 0.10), loc=(0, 0.0, -3.05), mat=m_pad, bevel=0.03)
    backrest = create_box("back", (2.15, 0.10, 0.52), loc=(0, -0.30, -2.75), mat=m_orange, bevel=0.03)
    arm_l = create_box("arm_l", (0.06, 0.55, 0.45), loc=(-1.06, -0.05, -2.80), mat=m_steel, bevel=0.01)
    arm_r = create_box("arm_r", (0.06, 0.55, 0.45), loc=(1.06, -0.05, -2.80), mat=m_steel, bevel=0.01)
    safety = create_box("safety", (2.12, 0.045, 0.045), loc=(0, 0.35, -2.72), mat=m_steel, bevel=0.01)
    footrest = create_box("foot", (1.85, 0.06, 0.04), loc=(0, 0.38, -3.55), mat=m_steel, bevel=0.01)

    join_into(grip, [hanger, bar_back, seat, backrest, arm_l, arm_r, safety, footrest])
    export_glb("chairlift.glb")


def build_lift_pylon():
    clear_scene()
    m_galv = make_mat("GalvanizedSteel", (0.58, 0.62, 0.66), roughness=0.42, metallic=0.82)
    m_conc = make_mat("Concrete", (0.48, 0.50, 0.52), roughness=0.88)
    m_rubber = make_mat("SheaveWheel", (0.08, 0.08, 0.09), roughness=0.55)
    m_yellow = make_mat("HazardYellow", (0.95, 0.72, 0.05), roughness=0.38)

    # Concrete footing extends down to -2.5m so it embeds cleanly into steep slopes
    base = create_box("base", (2.4, 2.4, 4.0), loc=(0, 0, -0.8), mat=m_conc, bevel=0.08)
    # Tapered steel mast up to 14.0m
    bpy.ops.mesh.primitive_cone_add(vertices=12, radius1=0.62, radius2=0.38, depth=13.5, location=(0, 0, 7.25))
    mast = bpy.context.active_object
    mast.name = "mast"
    mast.data.materials.append(m_galv)
    set_smooth(mast)

    # Top crossarm (width 6.8m along X, cable runs along Y)
    crossarm = create_box("crossarm", (6.8, 0.55, 0.55), loc=(0, 0, 14.0), mat=m_galv, bevel=0.05)
    catwalk = create_box("catwalk", (6.4, 0.90, 0.10), loc=(0, -0.55, 13.45), mat=m_galv)
    brace_l = create_box("br_l", (2.4, 0.22, 0.22), loc=(-1.4, 0, 13.0), rot=(0, math.radians(-35), 0), mat=m_galv)
    brace_r = create_box("br_r", (2.4, 0.22, 0.22), loc=(1.4, 0, 13.0), rot=(0, math.radians(35), 0), mat=m_galv)
    number_plate = create_box("plate", (0.65, 0.12, 0.85), loc=(0, 0.45, 12.2), mat=m_yellow, bevel=0.02)

    extras = [mast, crossarm, catwalk, brace_l, brace_r, number_plate]
    # Sheave batteries on left & right cable tracks (x = +-3.2m)
    for sx in (-3.2, 3.2):
        beam = create_box(f"sbeam_{sx}", (0.28, 3.2, 0.28), loc=(sx, 0, 13.7), mat=m_galv, bevel=0.03)
        extras.append(beam)
        for wy in (-1.2, -0.4, 0.4, 1.2):
            wheel = create_cylinder(f"wheel_{sx}_{wy}", 0.26, 0.14, loc=(sx, wy, 13.95), rot=(0, math.pi / 2, 0), verts=14, mat=m_rubber)
            extras.append(wheel)

    join_into(base, extras)
    export_glb("lift_pylon.glb")


def build_summit_lodge():
    """Iconic Guangmingding 1325m Sunset Cafe & Panoramic Viewing Deck."""
    clear_scene()
    m_stone = make_mat("AlpineStone", (0.34, 0.35, 0.37), roughness=0.88)
    m_timber = make_mat("CedarTimber", (0.44, 0.26, 0.14), roughness=0.68)
    m_metal = make_mat("DarkSteel", (0.12, 0.13, 0.16), roughness=0.36, metallic=0.75)
    m_snow = make_mat("RoofSnow", (0.94, 0.96, 0.99), roughness=0.45)
    m_glow = make_mat("WarmWindow", (1.0, 0.78, 0.45), roughness=0.08, metallic=0.2, emission=(1.0, 0.70, 0.32), emission_strength=2.6)

    # Deep stone foundation plinth so it sits cleanly on summit peak
    plinth = create_box("plinth", (24.0, 16.0, 8.0), loc=(0, 0, -2.5), mat=m_stone, bevel=0.15)
    # Cantilevered panoramic sunset viewing deck facing West (-X)
    deck = create_box("deck", (32.0, 20.0, 0.65), loc=(-3.5, 0, 1.6), mat=m_timber, bevel=0.08)
    # Main glass pavilion hall
    hall_core = create_box("hall", (19.0, 12.5, 5.4), loc=(1.5, 0, 4.5), mat=m_glow)
    # Exterior dark steel structural mullions
    extras = [deck, hall_core]
    for mx in range(-7, 11, 3):
        extras.append(create_box(f"mul_f_{mx}", (0.28, 0.35, 5.6), loc=(mx, 6.3, 4.5), mat=m_metal))
        extras.append(create_box(f"mul_b_{mx}", (0.28, 0.35, 5.6), loc=(mx, -6.3, 4.5), mat=m_metal))
    for my in (-6.0, -2.0, 2.0, 6.0):
        extras.append(create_box(f"mul_w_{my}", (0.35, 0.28, 5.6), loc=(-8.0, my, 4.5), mat=m_metal))

    # Dramatic cantilevered alpine butterfly/sloped roof with snow cap
    roof_steel = create_box("roof_s", (24.5, 16.5, 0.75), loc=(0.5, 0, 7.9), rot=(0, math.radians(-8), 0), mat=m_metal, bevel=0.12)
    roof_snow = create_box("roof_snow", (24.0, 16.0, 0.55), loc=(0.5, 0, 8.45), rot=(0, math.radians(-8), 0), mat=m_snow, bevel=0.22)
    # Deck glass/steel perimeter railing
    rail_w = create_box("rail_w", (0.18, 19.6, 1.1), loc=(-19.3, 0, 2.45), mat=m_metal)
    rail_n = create_box("rail_n", (31.6, 0.18, 1.1), loc=(-3.5, 9.8, 2.45), mat=m_metal)
    rail_s = create_box("rail_s", (31.6, 0.18, 1.1), loc=(-3.5, -9.8, 2.45), mat=m_metal)
    # Summit architectural mast / beacon
    beacon_pole = create_cylinder("beacon_p", 0.14, 5.0, loc=(-16.5, 0, 4.3), verts=10, mat=m_metal)
    beacon_orb = create_uv_sphere("beacon_o", 0.45, loc=(-16.5, 0, 6.9), mat=m_glow)

    extras.extend([roof_steel, roof_snow, rail_w, rail_n, rail_s, beacon_pole, beacon_orb])
    join_into(plinth, extras)
    export_glb("summit_lodge.glb")


def build_base_lodge():
    """Modern Jiangjunshan Base Ski Hall (雪具大厅)."""
    clear_scene()
    m_stone = make_mat("BaseStone", (0.38, 0.40, 0.43), roughness=0.85)
    m_timber = make_mat("BaseTimber", (0.50, 0.32, 0.18), roughness=0.65)
    m_metal = make_mat("BaseRoof", (0.14, 0.16, 0.20), roughness=0.38, metallic=0.65)
    m_snow = make_mat("RoofSnow", (0.94, 0.96, 0.99), roughness=0.45)
    m_glow = make_mat("LobbyGlow", (1.0, 0.82, 0.52), roughness=0.1, emission=(1.0, 0.76, 0.40), emission_strength=2.2)

    base = create_box("plinth", (52.0, 24.0, 8.0), loc=(0, 0, -2.5), mat=m_stone, bevel=0.15)
    wing_l = create_box("wing_l", (18.0, 18.0, 8.5), loc=(-16.0, 0, 5.5), mat=m_timber, bevel=0.1)
    wing_r = create_box("wing_r", (18.0, 18.0, 8.5), loc=(16.0, 0, 5.5), mat=m_timber, bevel=0.1)
    atrium = create_box("atrium", (18.0, 20.0, 9.8), loc=(0, 0, 6.2), mat=m_glow)
    # Pitched chalet roof wings + snow
    roof_l = create_box("rl", (28.0, 23.0, 1.0), loc=(-13.5, 0, 11.4), rot=(0, math.radians(-14), 0), mat=m_metal, bevel=0.12)
    roof_r = create_box("rr", (28.0, 23.0, 1.0), loc=(13.5, 0, 11.4), rot=(0, math.radians(14), 0), mat=m_metal, bevel=0.12)
    snow_l = create_box("sl", (27.4, 22.4, 0.65), loc=(-13.5, 0, 12.1), rot=(0, math.radians(-14), 0), mat=m_snow, bevel=0.25)
    snow_r = create_box("sr", (27.4, 22.4, 0.65), loc=(13.5, 0, 12.1), rot=(0, math.radians(14), 0), mat=m_snow, bevel=0.25)
    canopy = create_box("canopy", (22.0, 6.0, 0.45), loc=(0, 12.5, 4.6), mat=m_metal, bevel=0.06)

    join_into(base, [wing_l, wing_r, atrium, roof_l, roof_r, snow_l, snow_r, canopy])
    export_glb("base_lodge.glb")


def build_pine_tree():
    """Snow-laden Siberian alpine spruce optimized for instancing thousands of trees."""
    clear_scene()
    m_bark = make_mat("PineBark", (0.14, 0.09, 0.06), roughness=0.92)
    m_needle = make_mat("SpruceNeedle", (0.03, 0.11, 0.07), roughness=0.84)
    m_snow = make_mat("TreeSnow", (0.80, 0.85, 0.91), roughness=0.55)

    trunk = create_cylinder("trunk", 0.24, 3.6, loc=(0, 0, 1.6), verts=7, mat=m_bark)
    extras = []
    tiers = [
        (2.4, 2.35, 3.0),
        (4.1, 1.95, 2.7),
        (5.7, 1.50, 2.4),
        (7.1, 1.05, 2.1),
        (8.3, 0.62, 1.8),
    ]
    for idx, (z, rad, h) in enumerate(tiers):
        bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=rad, radius2=0.12, depth=h, location=(0, 0, z))
        cone = bpy.context.active_object
        cone.rotation_euler = (0, 0, idx * 0.45)
        cone.data.materials.append(m_needle)
        set_smooth(cone)
        extras.append(cone)

        # Thick alpine snow cap resting on upper tier surface
        bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=rad * 0.88, radius2=0.14, depth=h * 0.58, location=(0, 0, z + h * 0.25))
        scap = bpy.context.active_object
        scap.rotation_euler = (0, 0, idx * 0.45)
        scap.data.materials.append(m_snow)
        set_smooth(scap)
        extras.append(scap)

    join_into(trunk, extras)
    export_glb("pine_tree.glb")


if __name__ == "__main__":
    build_character("skier")
    build_character("snowboarder")
    build_gondola()
    build_chairlift()
    build_lift_pylon()
    build_summit_lodge()
    build_base_lodge()
    build_pine_tree()
    print("ALL BLENDER AAA ASSETS GENERATED SUCCESSFULLY!")
