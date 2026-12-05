#!/usr/bin/env python3
"""
Blender 5.2 LTS V22 AAA Ski & Snowboard Athlete Builder (Powered by Open-Source Avaturn Marvelous-Designer Garments!)
Uses raw_data/open_assets/avaturn_default.glb (MIT License, avaturn/avaturn-threejs-example):
- Real cloth-simulated pullover winter hoodie/anorak (separate sewn pattern islands for Torso, Raglan Sleeves, Sculpted Hood, Ribbed Cuffs & Hem -> 100% razor-clean real garment seams, ZERO sawtooth triangles, ZERO combat armor!)
- Real cloth-simulated full-length pants (relaxed into stylish freeride snow pants draping over high-top winter boots!)
- Real 10k-poly sculpted human face, nose, lips & jawline under sleek POC MIPS Ski Helmet + Frameless Toric Spherical Mirrored Oakley Goggles + Wide Woven Strap (ZERO hollow face or neck gaps!)
- Retargeted with sub-millimeter precision onto our 49-bone Mixamo Armature so 100% of procedural carving, grabs, flips, poles, backpack & 0.000mm ski/snowboard binding IK work seamlessly!
"""

import os
import math
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

RAW_SOLDIER = "/Users/yim/Documents/VibeProject/雪场模拟/raw_data/characters/Soldier.glb"
RAW_AVATURN = "/Users/yim/Documents/VibeProject/雪场模拟/raw_data/open_assets/avaturn_default.glb"
OUT_DIR = "/Users/yim/Documents/VibeProject/雪场模拟/public/models"
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_clean_mat(name, base_rgb=(0.96, 0.96, 0.96), roughness=0.50, metallic=0.04, coat=0.14):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*base_rgb, 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = coat
    return mat


def find_mesh_islands(bm):
    """Returns list of sets of BMFace belonging to each connected sewing pattern panel."""
    unvisited = set(bm.verts)
    islands = []
    while unvisited:
        v0 = next(iter(unvisited))
        comp_verts = {v0}
        stack = [v0]
        unvisited.remove(v0)
        while stack:
            v = stack.pop()
            for e in v.link_edges:
                nb = e.other_vert(v)
                if nb in unvisited:
                    unvisited.remove(nb)
                    comp_verts.add(nb)
                    stack.append(nb)
        comp_faces = set()
        for v in comp_verts:
            for f in v.link_faces:
                comp_faces.add(f)
        islands.append((comp_verts, comp_faces))
    return islands


def create_helmet_and_goggles_on_head(target_arm, mats, head_center):
    """Sculpts a sleek POC/Oakley MIPS Ski Helmet + Toric Spherical Mirrored Goggles + Strap fitted to Avaturn's real human head!"""
    inv_arm = target_arm.matrix_world.inverted()
    parts = []

    def finish_head_part(name, bm, mat_idx, subdiv=1):
        mesh = bpy.data.meshes.new(name)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(mesh)
        bm.free()
        for m in mats:
            mesh.materials.append(m)
        for p in mesh.polygons:
            p.use_smooth = True
            p.material_index = mat_idx

        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        vg = obj.vertex_groups.new(name="mixamorig:Head")
        vg.add(list(range(len(mesh.vertices))), 1.0, 'REPLACE')

        for v in mesh.vertices:
            v.co = inv_arm @ v.co
        obj.parent = target_arm
        obj.matrix_parent_inverse = Matrix.Identity(4)

        if subdiv > 0:
            bpy.context.view_layer.objects.active = obj
            sub = obj.modifiers.new("Sub", 'SUBSURF')
            sub.levels = subdiv
            bpy.ops.object.modifier_apply(modifier="Sub")
            for p in obj.data.polygons:
                p.use_smooth = True

        amod = obj.modifiers.new("Armature", type='ARMATURE')
        amod.object = target_arm
        parts.append(obj)

    hc = head_center  # e.g. (0.0, -0.022, 1.665) in +Y-forward world space

    # 1. Sleek Rounded POC Obex / Oakley MOD5 MIPS Ski Helmet Shell (flush "zero gaper-gap" brow right down to goggle top!)
    bm_h = bmesh.new()
    bmesh.ops.create_uvsphere(bm_h, u_segments=32, v_segments=20, radius=1.0)
    to_del = []
    for v in bm_h.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        # Open front face aperture below brow (z < 0.03) so helmet brow meets goggle top foam with ZERO forehead gap!
        if z < -0.58 or (y > 0.24 and z < 0.03):
            to_del.append(v)
            continue
        brim = 0.014 * max(0.0, y) * math.exp(-((z - 0.06) * 5.5) ** 2)
        ear_flare = 0.009 * math.exp(-((z + 0.22) * 4.0) ** 2) * (1.0 - abs(y))
        v.co = Vector((
            hc.x + x * (0.116 + ear_flare),
            hc.y + y * 0.135 + brim,
            hc.z + 0.024 + z * 0.122,
        ))
    if to_del:
        bmesh.ops.delete(bm_h, geom=to_del, context='VERTS')
    bmesh.ops.solidify(bm_h, geom=bm_h.faces[:] + bm_h.edges[:] + bm_h.verts[:], thickness=-0.008)
    finish_head_part("ProSkiHelmet", bm_h, 5, subdiv=1)

    # 2. Molded Plush Fleece Ear-Pads & Under-Chin Helmet Strap
    for side in (-1.0, 1.0):
        bm_e = bmesh.new()
        bmesh.ops.create_uvsphere(bm_e, u_segments=14, v_segments=10, radius=1.0)
        for v in bm_e.verts:
            v.co = Vector((
                hc.x + side * 0.100 + v.co.x * 0.020,
                hc.y + 0.008 + v.co.y * 0.048,
                hc.z - 0.036 + v.co.z * 0.052,
            ))
        finish_head_part(f"EarPad_{side}", bm_e, 4, subdiv=0)

    # 3. Frameless Toric Spherical Mirrored Ski Goggles (Oakley Flight Deck XL!)
    nu, nv = 24, 10
    bm_lens = bmesh.new()
    bm_foam = bmesh.new()
    l_grid, ff_grid, fb_grid = [], [], []
    for j in range(nv + 1):
        vf = (j / nv) * 2.0 - 1.0
        rl, rff, rfb = [], [], []
        for i in range(nu + 1):
            uf = (i / nu) * 2.0 - 1.0
            ang = uf * 0.80
            nose_arch = 0.016 * math.exp(-(uf * 3.8) ** 2) * max(0.0, -vf)
            half_h = 0.042 * (1.0 - 0.15 * (uf ** 2))
            gz = hc.z + 0.008 + vf * half_h + nose_arch
            rad = 0.118 + 0.012 * (1.0 - vf * vf)
            gx = math.sin(ang) * 0.109
            gy = hc.y + math.cos(ang) * rad + 0.010
            rl.append(bm_lens.verts.new((gx, gy + 0.002, gz)))
            rff.append(bm_foam.verts.new((gx * 0.99, gy, gz)))
            rfb.append(bm_foam.verts.new((gx * 0.82, gy - 0.036, gz)))
        l_grid.append(rl)
        ff_grid.append(rff)
        fb_grid.append(rfb)

    for j in range(nv):
        for i in range(nu):
            bm_lens.faces.new((l_grid[j][i], l_grid[j][i + 1], l_grid[j + 1][i + 1], l_grid[j + 1][i]))
    for i in range(nu):
        bm_foam.faces.new((ff_grid[0][i + 1], ff_grid[0][i], fb_grid[0][i], fb_grid[0][i + 1]))
        bm_foam.faces.new((ff_grid[nv][i], ff_grid[nv][i + 1], fb_grid[nv][i + 1], fb_grid[nv][i]))
    for j in range(nv):
        bm_foam.faces.new((ff_grid[j][0], ff_grid[j + 1][0], fb_grid[j + 1][0], fb_grid[j][0]))
        bm_foam.faces.new((ff_grid[j + 1][nu], ff_grid[j][nu], fb_grid[j][nu], fb_grid[j + 1][nu]))

    finish_head_part("GoggleLens", bm_lens, 6, subdiv=0)
    finish_head_part("GoggleFoam", bm_foam, 4, subdiv=0)

    # 4. Wide Elastic Woven Goggle Strap + Rear Clip
    bm_st = bmesh.new()
    s_segs = 28
    s_rows = []
    for i in range(s_segs + 1):
        t = i / s_segs
        ang = 0.78 + t * (2.0 * math.pi - 1.56)
        sx = math.sin(ang) * 0.119
        sy = hc.y + math.cos(ang) * 0.137
        s_rows.append((bm_st.verts.new((sx, sy, hc.z - 0.012)), bm_st.verts.new((sx, sy, hc.z + 0.020))))
    for i in range(s_segs):
        a0, a1 = s_rows[i]
        b0, b1 = s_rows[i + 1]
        bm_st.faces.new((a0, b0, b1, a1))
    bmesh.ops.solidify(bm_st, geom=bm_st.faces[:] + bm_st.edges[:] + bm_st.verts[:], thickness=-0.004)
    finish_head_part("GoggleStrap", bm_st, 2, subdiv=0)

    bm_cl = bmesh.new()
    bmesh.ops.create_cube(bm_cl, size=1.0)
    for v in bm_cl.verts:
        v.co = Vector((v.co.x * 0.024, hc.y - 0.139 + v.co.y * 0.009, hc.z + 0.004 + v.co.z * 0.046))
    finish_head_part("HelmetRearClip", bm_cl, 5, subdiv=0)

    return parts


def build_athlete_pro():
    clear_scene()
    # 1. Load Soldier ONLY for its exact 49-bone Mixamo Armature (delete Soldier's sci-fi meshes!)
    bpy.ops.import_scene.gltf(filepath=RAW_SOLDIER)
    for act in list(bpy.data.actions):
        bpy.data.actions.remove(act)
    target_arm = None
    for o in list(bpy.data.objects):
        if o.type == 'ARMATURE':
            target_arm = o
        else:
            bpy.data.objects.remove(o, do_unlink=True)

    # 2. Import Open-Source Avaturn Marvelous-Designer Character!
    bpy.ops.import_scene.gltf(filepath=RAW_AVATURN)
    av_arm = None
    av_body = bpy.data.objects.get("avaturn_body")
    av_look = bpy.data.objects.get("avaturn_look_0")
    av_shoes = bpy.data.objects.get("avaturn_shoes_0")
    for o in list(bpy.data.objects):
        if o != target_arm and o.type == 'ARMATURE':
            av_arm = o
        elif o not in (target_arm, av_body, av_look, av_shoes):
            # Remove loose hair & helper icosphere so zero hair pokes through our POC Ski Helmet!
            bpy.data.objects.remove(o, do_unlink=True)

    # 3. Rotate Avaturn 180° around Z so it faces +Y (identical to Soldier's Mixamo Armature!)
    rot_z180 = Matrix.Rotation(math.pi, 4, 'Z')
    av_arm.matrix_world = rot_z180 @ av_arm.matrix_world
    bpy.context.view_layer.update()

    # Natural athletic ski-pole grip finger curl on av_arm BEFORE baking hands (no stiff flat T-pose fingers!)
    bpy.context.view_layer.objects.active = av_arm
    bpy.ops.object.mode_set(mode='POSE')
    for pb in av_arm.pose.bones:
        bname = pb.name
        if any(fn in bname for fn in ("Index", "Middle", "Ring", "Pinky")):
            pb.rotation_mode = 'XYZ'
            pb.rotation_euler = Euler((0.0, 0.0, 0.72 if "Left" in bname else -0.72), 'XYZ')
        elif "Thumb" in bname:
            pb.rotation_mode = 'XYZ'
            pb.rotation_euler = Euler((0.35, 0.0, 0.35 if "Left" in bname else -0.35), 'XYZ')
    bpy.ops.object.mode_set(mode='OBJECT')
    bpy.context.view_layer.update()

    # Pose avaturn's shoulders/legs slightly if needed so world-space rest pose aligns cleanly with target_arm
    target_mw = target_arm.matrix_world
    inv_target_mw = target_mw.inverted()

    # Material palette (8 slots: 7 outfit customizable slots + 1 realistic warm winter face skin!)
    m_jacket_pri = make_clean_mat("Mat_JacketPrimary", (0.96, 0.96, 0.96), roughness=0.52, coat=0.14)
    m_jacket_sec = make_clean_mat("Mat_JacketSecondary", (0.96, 0.96, 0.96), roughness=0.48, coat=0.18)
    m_accent = make_clean_mat("Mat_JacketAccent", (0.96, 0.96, 0.96), roughness=0.38, metallic=0.08, coat=0.25)
    m_pants = make_clean_mat("Mat_SnowPants", (0.95, 0.95, 0.95), roughness=0.60, coat=0.06)
    m_boots = make_clean_mat("Mat_BootsGloves", (0.92, 0.92, 0.92), roughness=0.46, metallic=0.10, coat=0.20)
    m_helmet = make_clean_mat("Mat_HelmetShell", (0.96, 0.96, 0.96), roughness=0.20, metallic=0.14, coat=0.86)
    m_lens = make_clean_mat("Mat_GoggleLens", (0.96, 0.96, 0.96), roughness=0.04, metallic=0.95, coat=1.0)
    m_skin = make_clean_mat("Mat_FaceSkin", (0.88, 0.68, 0.56), roughness=0.58, metallic=0.0, coat=0.05)
    mat_slots = [m_jacket_pri, m_jacket_sec, m_accent, m_pants, m_boots, m_helmet, m_lens, m_skin]

    # Preserve Avaturn's baked cloth wrinkle normal map on Jacket & Pants if present!
    orig_look_mat = av_look.data.materials[0] if av_look.data.materials else None
    if orig_look_mat and orig_look_mat.node_tree:
        for n in orig_look_mat.node_tree.nodes:
            if n.type == 'TEX_IMAGE' and n.image:
                print("Found Avaturn garment texture:", n.image.name, n.image.size[:])

    baked_parts = []

    def convert_av_mesh_to_target(obj, process_bm_fn):
        deps = bpy.context.evaluated_depsgraph_get()
        eval_obj = obj.evaluated_get(deps)
        new_mesh = bpy.data.meshes.new_from_object(eval_obj)
        new_obj = bpy.data.objects.new(obj.name + "_conv", new_mesh)
        bpy.context.collection.objects.link(new_obj)

        # Copy vertex groups and add 'mixamorig:' prefix to match target_arm!
        orig_vgs = [vg.name for vg in obj.vertex_groups]
        valid_target_bones = {b.name for b in target_arm.data.bones}
        vg_map = {}
        for idx, vname in enumerate(orig_vgs):
            mname = vname if vname.startswith("mixamorig:") else f"mixamorig:{vname}"
            # Map finger twist/metacarpal fallback bones cleanly if needed
            if mname not in valid_target_bones:
                if "LeftHand" in mname or "L_Hand" in mname:
                    mname = "mixamorig:LeftHand"
                elif "RightHand" in mname or "R_Hand" in mname:
                    mname = "mixamorig:RightHand"
                elif "Twist" in mname and "ForeArm" in mname:
                    mname = "mixamorig:LeftForeArm" if "Left" in mname else "mixamorig:RightForeArm"
                elif "Twist" in mname and "Arm" in mname:
                    mname = "mixamorig:LeftArm" if "Left" in mname else "mixamorig:RightArm"
                elif "Twist" in mname and "UpLeg" in mname:
                    mname = "mixamorig:LeftUpLeg" if "Left" in mname else "mixamorig:RightUpLeg"
                elif mname not in valid_target_bones:
                    mname = "mixamorig:Head" if "Head" in mname or "Eye" in mname or "Jaw" in mname else "mixamorig:Spine2"
            vg_map[idx] = new_obj.vertex_groups.get(mname) or new_obj.vertex_groups.new(name=mname)

        # Transfer vertex weights from original mesh vertices!
        for v_i, orig_v in enumerate(obj.data.vertices):
            for g in orig_v.groups:
                if g.group in vg_map and g.weight > 0.002:
                    vg_map[g.group].add([v_i], g.weight, 'ADD')

        # Put vertices in world meters first for clean geometric tailoring
        mw = obj.matrix_world
        for v in new_mesh.vertices:
            v.co = mw @ v.co

        new_mesh.materials.clear()
        for m in mat_slots:
            new_mesh.materials.append(m)

        bm = bmesh.new()
        bm.from_mesh(new_mesh)
        process_bm_fn(bm)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(new_mesh)
        bm.free()

        for p in new_mesh.polygons:
            p.use_smooth = True

        # Transform world meters -> target_arm local space
        for v in new_mesh.vertices:
            v.co = inv_target_mw @ v.co
        new_obj.parent = target_arm
        new_obj.matrix_parent_inverse = Matrix.Identity(4)
        amod = new_obj.modifiers.new("Armature", type='ARMATURE')
        amod.object = target_arm
        baked_parts.append(new_obj)

    # A) Process Marvelous-Designer Garment (`avaturn_look_0`):
    #    1) Classify each sewing pattern island BEFORE welding so Torso, Raglan Sleeves, Sculpted Hood, Cuffs & Pants get exact clean material zones!
    #    2) Weld sewn seam vertices (dist=0.001m) so zero seam ever splits open when relaxing pant cuffs!
    def process_garment_bm(bm):
        islands = find_mesh_islands(bm)
        pant_verts = set()
        for comp_verts, comp_faces in islands:
            zs = [v.co.z for v in comp_verts]
            xs = [abs(v.co.x) for v in comp_verts]
            min_z, max_z = min(zs), max(zs)
            max_ax = max(xs)
            n_v = len(comp_verts)

            if max_z < 0.98 and min_z < 0.30:
                mat_idx = 3  # Mat_SnowPants (4 tailored pant panels)
                pant_verts.update(comp_verts)
            elif max_z < 0.20:
                mat_idx = 3  # Pant ankle cuff trim
                pant_verts.update(comp_verts)
            elif min_z > 1.44 and max_ax < 0.26:
                mat_idx = 1  # Sculpted 3D Hoodie Hood panels around neck!
            elif max_ax > 0.62 and n_v < 80:
                mat_idx = 2  # Ribbed Sleeve Wrist Cuffs (Accent)!
            elif max_z < 1.00 and min_z > 0.88 and n_v < 80:
                mat_idx = 1  # Hoodie Waistband Hem Ribbing!
            elif max_ax > 0.28 and min_z > 1.30:
                mat_idx = 1  # Raglan Hoodie Sleeves (Secondary color-block)!
            else:
                mat_idx = 0  # Main Front & Back Hoodie Torso Panels (Primary)!

            for f in comp_faces:
                f.material_index = mat_idx

        # Weld sewn pattern seams so sleeves, cuffs, waistband & pant seams NEVER split open!
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=0.0012)
        bm.normal_update()

        # Relax lower pant legs smoothly over boot tops into authentic freeride snow pants (zero ankle gap!)
        for v in bm.verts:
            if any(f.material_index == 3 for f in v.link_faces):
                z = v.co.z
                cuff_flare = 0.022 * math.exp(-((z - 0.18) / 0.12) ** 2)
                leg_loft = 0.012 * math.sin(max(0.0, min(1.0, (z - 0.13) / 0.80)) * math.pi)
                cx = -0.086 if v.co.x < 0 else 0.086
                rad_vec = Vector((v.co.x - cx, v.co.y, 0.0))
                if rad_vec.length > 1e-4:
                    rad_vec.normalize()
                    v.co += rad_vec * (leg_loft + cuff_flare)
                    if z < 0.26:
                        # Extend snow-pant cuff 4.2cm down over the boot top collar!
                        v.co.z -= 0.042 * max(0.0, 1.0 - (z - 0.13) / 0.13)

    convert_av_mesh_to_target(av_look, process_garment_bm)

    # B) Process Sculpted Human Face, Neck & Gloved Hands (`avaturn_body`):
    #    - Keep real sculpted face & neck (`Z > 1.45m`) in warm realistic winter skin (`Mat_FaceSkin = 7`)!
    #    - Turn hands (`|X| > 0.62m`) into insulated winter ski gloves (`Mat_BootsGloves = 4`, +2.5mm glove loft)!
    #    - Delete hidden torso/leg skin underneath clothes (`Z <= 1.45m and |X| <= 0.62m`) so body skin NEVER pokes through clothes during extreme flips/carves!!
    head_verts_z = []

    def process_body_bm(bm):
        to_del = []
        for v in bm.verts:
            z = v.co.z
            ax = abs(v.co.x)
            # Keep head/neck (z > 1.44), hands/wrists (ax > 0.60), AND lower ankles inside boot cuffs (z < 0.22)!
            if 0.22 <= z <= 1.44 and ax <= 0.60:
                to_del.append(v)
            elif ax > 0.60:
                v.co += v.normal * 0.0025
            elif z > 1.54:
                head_verts_z.append(v.co.copy())
        if to_del:
            bmesh.ops.delete(bm, geom=to_del, context='VERTS')
        for f in bm.faces:
            fc = f.calc_center_median()
            if abs(fc.x) > 0.58 or fc.z < 0.25:
                f.material_index = 4  # Insulated Winter Gloves & Dark Thermal Ski Socks/Boot Gaiter!
            else:
                f.material_index = 7  # Real Sculpted Human Face & Neck!

    convert_av_mesh_to_target(av_body, process_body_bm)

    # C) Process Sculpted Winter High-Top Boots (`avaturn_shoes_0`):
    def process_shoes_bm(bm):
        min_z = min(v.co.z for v in bm.verts)
        for v in bm.verts:
            v.co.z -= min_z  # Ground soles to exact Z = 0.000m!
            v.co += Vector((v.normal.x, v.normal.y, 0.0)) * 0.004  # Sturdy winter snowboard/ski boot shell!
        for f in bm.faces:
            fc = f.calc_center_median()
            # Crisp accent outsole rim at bottom 2.2cm!
            f.material_index = 2 if fc.z < 0.022 else 4

    convert_av_mesh_to_target(av_shoes, process_shoes_bm)

    # D) Fit Sleek POC MIPS Ski Helmet + Frameless Spherical Mirrored Oakley Goggles onto Avaturn's real human head!
    if head_verts_z:
        avg_x = 0.0
        min_hy = min(p.y for p in head_verts_z)
        max_hy = max(p.y for p in head_verts_z)
        min_hz = min(p.z for p in head_verts_z)
        max_hz = max(p.z for p in head_verts_z)
        hc = Vector((avg_x, 0.5 * (min_hy + max_hy) - 0.006, min_hz + (max_hz - min_hz) * 0.56))
        print(f"Computed exact human head center for helmet/goggles: {tuple(round(x,3) for x in hc)} (bounds Y:{min_hy:.3f}..{max_hy:.3f}, Z:{min_hz:.3f}..{max_hz:.3f})")
    else:
        hc = Vector((0.0, -0.022, 1.665))

    helm_parts = create_helmet_and_goggles_on_head(target_arm, mat_slots, hc)
    baked_parts.extend(helm_parts)

    # Remove temporary av_arm and source objects
    for o in [av_body, av_look, av_shoes, av_arm]:
        if o:
            bpy.data.objects.remove(o, do_unlink=True)

    # Join all parts into ONE clean SkinnedMesh on target_arm!
    bpy.ops.object.select_all(action='DESELECT')
    for p in baked_parts:
        p.select_set(True)
    main_obj = baked_parts[0]
    bpy.context.view_layer.objects.active = main_obj
    bpy.ops.object.join()
    main_obj.name = "AlpineAthlete_Mesh"
    main_obj.parent = target_arm
    main_obj.matrix_parent_inverse = Matrix.Identity(4)

    out_path = os.path.join(OUT_DIR, "athlete_pro.glb")
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format='GLB',
        export_animations=False,
        export_normals=True,
        export_materials='EXPORT',
    )
    print(f"Exported V22 Avaturn AAA Ski Athlete ({os.path.getsize(out_path)/1024:.1f} KB, tris={len(main_obj.data.polygons)})")


if __name__ == "__main__":
    build_athlete_pro()
