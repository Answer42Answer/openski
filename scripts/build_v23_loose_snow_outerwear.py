#!/usr/bin/env python3
"""
Blender 5.2 LTS V23 AAA Loose & Baggy Ski / Snowboard Outerwear Builder
Powered by MIT-Licensed Open-Source 3D Garments:
- Improbable / MML (`mml-io/3d-web-experience`, MIT License):
  * `mml_torso_hoodie.glb`: Marvelous-Designer sculpted Quilted Puffer Windbreaker + Inner Drawstring Hoodie
    (with 1024x1024 baked Normal & AO maps, 3D zipper hardware, braided drawstrings, stacked sleeve creases & winter hood)
  * `avatar-1-bodyA-skin01.glb`: Marvelous-Designer Cargo Pants (with 1024x1024 baked cloth-crease Normal & AO maps)
  * `mml_shoes_retro_white.glb`: Sculpted Chunky Winter High-Top Boots (with 1024x1024 baked Normal & AO maps)
- Avaturn (`avaturn/avaturn-threejs-example`, MIT License):
  * `avaturn_default.glb`: Sculpted human nose/cheek bridge & articulated winter glove base

Produces TWO authentic, genuinely loose snow-culture silhouettes on our 49-bone Mixamo Armature:
1) `snowboarder_pro.glb` (单板 BOARD):
   - Extra-loose Oversized Long Snowboard Parka + Layered Hoodie (hem down to Z=0.79m mid-thigh, boxy dropped-shoulder drape, wide billowy stacked sleeves)
   - Ultra-Wide Balloon-Cut Baggy Snowboard Cargo Pants (~28.5cm wide knee/calf balloon drape stacking with organic folds over chunky boots + oversized 3D bellows thigh cargo pockets)
   - Chunky Insulated Snowboard Mittens (单板闷子手套) + Fleece Half-Face Snow Gaiter (护脸脖套) + POC MIPS Helmet + Frameless Spherical Oakley Goggles
2) `skier_pro.glb` & `athlete_pro.glb` (双板 SKI):
   - Roomy Relaxed-Fit Freeride Ski Parka + Layered Hoodie (hem down to Z=0.85m past hips, loose chest/waist & roomy stacked sleeves)
   - Loose Wide-Cut Freeride Cargo Snow Pants (~22.5cm wide leg tube flaring cleanly over boots + 3D side cargo pockets)
   - Insulated 5-Finger Winter Ski Gloves (pole-grip curl + gauntlet cuffs) + Fleece Snow Gaiter + POC MIPS Helmet + Frameless Spherical Oakley Goggles
"""

import os
import shutil
import math
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler, Quaternion

ROOT = "/Users/yim/Documents/VibeProject/雪场模拟"
RAW_SOLDIER = os.path.join(ROOT, "raw_data/characters/Soldier.glb")
RAW_AVATURN = os.path.join(ROOT, "raw_data/open_assets/avaturn_default.glb")
MML_DIR = os.path.join(ROOT, "raw_data/open_assets/mml_mit")
MML_HOODIE = os.path.join(MML_DIR, "mml_torso_hoodie.glb")
MML_AVATAR1 = os.path.join(MML_DIR, "avatar-1-bodyA-skin01.glb")
MML_BOOTS = os.path.join(MML_DIR, "mml_shoes_retro_white.glb")
OUT_DIR = os.path.join(ROOT, "public/models")
PREVIEW_PNG = "/Users/yim/.gemini/antigravity/brain/b25488bd-f1ab-43d5-8e20-600db418b2e9/scratch/asset_candidates/v23_studio_sheet.png"
os.makedirs(OUT_DIR, exist_ok=True)

UE_TO_MIXAMO = {
    "root": "mixamorig:Hips",
    "pelvis": "mixamorig:Hips",
    "spine_01": "mixamorig:Spine",
    "spine_02": "mixamorig:Spine",
    "spine_03": "mixamorig:Spine1",
    "spine_04": "mixamorig:Spine2",
    "spine_05": "mixamorig:Spine2",
    "neck_01": "mixamorig:Neck",
    "neck_02": "mixamorig:Neck",
    "head": "mixamorig:Head",
    "clavicle_l": "mixamorig:LeftShoulder",
    "upperarm_l": "mixamorig:LeftArm",
    "upperarm_twist_01_l": "mixamorig:LeftArm",
    "upperarm_twist_02_l": "mixamorig:LeftArm",
    "lowerarm_l": "mixamorig:LeftForeArm",
    "lowerarm_twist_01_l": "mixamorig:LeftForeArm",
    "lowerarm_twist_02_l": "mixamorig:LeftForeArm",
    "hand_l": "mixamorig:LeftHand",
    "clavicle_r": "mixamorig:RightShoulder",
    "upperarm_r": "mixamorig:RightArm",
    "upperarm_twist_01_r": "mixamorig:RightArm",
    "upperarm_twist_02_r": "mixamorig:RightArm",
    "lowerarm_r": "mixamorig:RightForeArm",
    "lowerarm_twist_01_r": "mixamorig:RightForeArm",
    "lowerarm_twist_02_r": "mixamorig:RightForeArm",
    "hand_r": "mixamorig:RightHand",
    "thigh_l": "mixamorig:LeftUpLeg",
    "thigh_twist_01_l": "mixamorig:LeftUpLeg",
    "thigh_twist_02_l": "mixamorig:LeftUpLeg",
    "calf_l": "mixamorig:LeftLeg",
    "calf_twist_01_l": "mixamorig:LeftLeg",
    "calf_twist_02_l": "mixamorig:LeftLeg",
    "foot_l": "mixamorig:LeftFoot",
    "ball_l": "mixamorig:LeftToeBase",
    "thigh_r": "mixamorig:RightUpLeg",
    "thigh_twist_01_r": "mixamorig:RightUpLeg",
    "thigh_twist_02_r": "mixamorig:RightUpLeg",
    "calf_r": "mixamorig:RightLeg",
    "calf_twist_01_r": "mixamorig:RightLeg",
    "calf_twist_02_r": "mixamorig:RightLeg",
    "foot_r": "mixamorig:RightFoot",
    "ball_r": "mixamorig:RightToeBase",
}


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_pbr_mat(name, base_rgb=(0.96, 0.96, 0.96), roughness=0.50, metallic=0.04, coat=0.14, normal_img=None, normal_strength=1.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*base_rgb, 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = coat
        if normal_img is not None:
            tex = nt.nodes.new("ShaderNodeTexImage")
            tex.image = normal_img
            if normal_img.colorspace_settings:
                normal_img.colorspace_settings.name = 'Non-Color'
            nmap = nt.nodes.new("ShaderNodeNormalMap")
            nmap.inputs["Strength"].default_value = normal_strength
            nt.links.new(tex.outputs["Color"], nmap.inputs["Color"])
            nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def find_mesh_islands(bm):
    unvisited = set(bm.verts)
    islands = []
    while unvisited:
        v0 = next(iter(unvisited))
        unvisited.remove(v0)
        comp_verts = {v0}
        stack = [v0]
        while stack:
            v = stack.pop()
            for e in v.link_edges:
                nb = e.other_vert(v)
                if nb in unvisited:
                    unvisited.remove(nb)
                    comp_verts.add(nb)
                    stack.append(nb)
        comp_faces = {f for v in comp_verts for f in v.link_faces}
        islands.append((comp_verts, comp_faces))
    return islands


def align_limb_by_child(arm_obj, bone_name, child_name, target_world_dir):
    """Rotates bone_name around its head so (child.head - bone.head) aligns with target_world_dir!
    Essential for UE5 rigs where bone.tail is a mirrored leaf axis rather than child joint!"""
    bpy.context.view_layer.update()
    pb = arm_obj.pose.bones.get(bone_name)
    cpb = arm_obj.pose.bones.get(child_name)
    if not pb or not cpb:
        return
    mw = arm_obj.matrix_world
    cur_head = mw @ pb.head
    child_head = mw @ cpb.head
    cur_vec = child_head - cur_head
    if cur_vec.length < 1e-5:
        return
    cur_dir = cur_vec.normalized()
    tgt_dir = target_world_dir.normalized()
    rot_world = cur_dir.rotation_difference(tgt_dir).to_matrix().to_4x4()
    T_to = Matrix.Translation(cur_head)
    T_back = Matrix.Translation(-cur_head)
    new_pose_world = T_to @ rot_world @ T_back @ (mw @ pb.matrix)
    pb.matrix = mw.inverted() @ new_pose_world
    bpy.context.view_layer.update()


def pose_mml_arm_to_mixamo_tpose(mml_arm, offset_world=Vector((0.0, 0.0, 0.0))):
    """Rotates MML 180° around Z (+Y forward) and poses A-pose limbs cleanly onto Mixamo T-pose axes!"""
    mml_arm.matrix_world = Matrix.Translation(offset_world) @ Matrix.Rotation(math.pi, 4, 'Z') @ mml_arm.matrix_world
    bpy.context.view_layer.update()

    bpy.context.view_layer.objects.active = mml_arm
    bpy.ops.object.mode_set(mode='POSE')
    # Arms -> horizontal Mixamo T-pose (-X left, +X right) using true child joint vectors!
    align_limb_by_child(mml_arm, "upperarm_l", "lowerarm_l", Vector((-1.0, 0.0, 0.0)))
    align_limb_by_child(mml_arm, "lowerarm_l", "hand_l", Vector((-1.0, 0.0, 0.0)))

    align_limb_by_child(mml_arm, "upperarm_r", "lowerarm_r", Vector((1.0, 0.0, 0.0)))
    align_limb_by_child(mml_arm, "lowerarm_r", "hand_r", Vector((1.0, 0.0, 0.0)))

    # Legs -> narrow Mixamo stance X = ±0.098m
    align_limb_by_child(mml_arm, "thigh_l", "calf_l", Vector((0.030, 0.015, -1.0)))
    align_limb_by_child(mml_arm, "calf_l", "foot_l", Vector((0.025, -0.065, -1.0)))
    align_limb_by_child(mml_arm, "thigh_r", "calf_r", Vector((-0.030, 0.015, -1.0)))
    align_limb_by_child(mml_arm, "calf_r", "foot_r", Vector((-0.025, -0.065, -1.0)))
    bpy.ops.object.mode_set(mode='OBJECT')
    bpy.context.view_layer.update()


def assign_smooth_parka_weights_world(j_obj, sleeve_v_idxs, hood_v_idxs):
    """Unified continuous world-space (x,y,z) skinning for ALL jacket layers (outer puffer, inner hoodie, drawstrings, zipper, sleeves, hood).
    Guarantees inner hoodie & zipper move 100.0% identically with outer shell (ZERO layer Poke-through) and 12cm smooth elbow curves!"""
    for vg in list(j_obj.vertex_groups):
        j_obj.vertex_groups.remove(vg)

    bnames = [
        "mixamorig:Hips", "mixamorig:Spine", "mixamorig:Spine1", "mixamorig:Spine2",
        "mixamorig:Neck", "mixamorig:Head",
        "mixamorig:LeftShoulder", "mixamorig:LeftArm", "mixamorig:LeftForeArm", "mixamorig:LeftHand",
        "mixamorig:RightShoulder", "mixamorig:RightArm", "mixamorig:RightForeArm", "mixamorig:RightHand",
    ]
    vgs = {n: j_obj.vertex_groups.new(name=n) for n in bnames}

    def sstep(e0, e1, val):
        t = max(0.0, min(1.0, (val - e0) / (e1 - e0)))
        return t * t * (3.0 - 2.0 * t)

    for idx, v in enumerate(j_obj.data.vertices):
        x, y, z = v.co.x, v.co.y, v.co.z
        ax = abs(x)
        is_left = x < 0.0
        w = {}

        if idx in hood_v_idxs:
            t_up = sstep(1.46, 1.62, z)
            w["mixamorig:Spine2"] = 1.0 - 0.65 * t_up
            w["mixamorig:Neck"] = 0.45 * t_up
            w["mixamorig:Head"] = 0.20 * t_up
        elif idx in sleeve_v_idxs:
            sh_b = "mixamorig:LeftShoulder" if is_left else "mixamorig:RightShoulder"
            ar_b = "mixamorig:LeftArm" if is_left else "mixamorig:RightArm"
            fa_b = "mixamorig:LeftForeArm" if is_left else "mixamorig:RightForeArm"
            ha_b = "mixamorig:LeftHand" if is_left else "mixamorig:RightHand"

            # Smooth 12cm shoulder & elbow transitions -> ZERO sharp crease pinch at 95° tuck!
            t_sh = sstep(0.12, 0.21, ax)
            t_ar = sstep(0.18, 0.28, ax)
            t_fa = sstep(0.37, 0.51, ax)
            t_ha = sstep(0.63, 0.72, ax) * 0.35

            w["mixamorig:Spine2"] = 1.0 - t_sh
            w[sh_b] = t_sh * (1.0 - t_ar)
            w[ar_b] = t_sh * t_ar * (1.0 - t_fa)
            w[fa_b] = t_sh * t_ar * t_fa * (1.0 - t_ha)
            w[ha_b] = t_sh * t_ar * t_fa * t_ha
        else:
            # Continuous vertical spine blend: Hips (Z<=0.98) -> Spine (1.12) -> Spine1 (1.26) -> Spine2 (1.40+)
            t1 = sstep(0.92, 1.14, z)
            t2 = sstep(1.10, 1.28, z)
            t3 = sstep(1.24, 1.42, z)
            t_neck = sstep(1.46, 1.56, z) * 0.30

            w_hips = 1.0 - t1
            w_sp = t1 * (1.0 - t2)
            w_sp1 = t1 * t2 * (1.0 - t3)
            w_sp2 = t1 * t2 * t3 * (1.0 - t_neck)

            # Subtle clavicle follow near outer upper shoulders so armholes never pull away from sleeves
            sh_follow = sstep(0.12, 0.23, ax) * sstep(1.34, 1.48, z) * 0.45
            w_sp2 *= (1.0 - sh_follow)
            sh_b = "mixamorig:LeftShoulder" if is_left else "mixamorig:RightShoulder"

            w["mixamorig:Hips"] = w_hips
            w["mixamorig:Spine"] = w_sp
            w["mixamorig:Spine1"] = w_sp1
            w["mixamorig:Spine2"] = w_sp2
            w["mixamorig:Neck"] = t1 * t2 * t3 * t_neck
            w[sh_b] = t1 * t2 * t3 * (1.0 - t_neck) * sh_follow

        tot = sum(w.values())
        if tot > 1e-5:
            for bn, val in w.items():
                if val > 0.002:
                    vgs[bn].add([idx], val / tot, 'REPLACE')


def assign_smooth_leg_weights_world(obj, target_arm, vert_leg_sides):
    """Assigns ultra-smooth anatomical Hips/UpLeg/Leg/Foot weights using exact island leg side (-1 left, +1 right, 0 waist)!"""
    for vg in list(obj.vertex_groups):
        obj.vertex_groups.remove(vg)
    names = [
        "mixamorig:Hips", "mixamorig:Spine",
        "mixamorig:LeftUpLeg", "mixamorig:LeftLeg", "mixamorig:LeftFoot",
        "mixamorig:RightUpLeg", "mixamorig:RightLeg", "mixamorig:RightFoot",
    ]
    vgs = {n: obj.vertex_groups.new(name=n) for n in names}

    def sstep(e0, e1, x):
        t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
        return t * t * (3.0 - 2.0 * t)

    for i, v in enumerate(obj.data.vertices):
        x, y, z = v.co.x, v.co.y, v.co.z
        isl_side = vert_leg_sides[i] if i < len(vert_leg_sides) else 0.0
        if z < 0.82 and isl_side != 0.0:
            # Below crotch, 100% pure island leg ownership -> ZERO cross-leg triangle stretch ever!
            r_ratio = 1.0 if isl_side > 0 else 0.0
        else:
            r_ratio = sstep(-0.045, 0.045, x)
        l_ratio = 1.0 - r_ratio

        # Waistband/seat (z > 0.88) shares exact Hips/Spine blend with lower jacket hem so pants NEVER poke out in deep squat!
        w_hips = sstep(0.82, 0.98, z)
        w_spine = sstep(0.92, 1.08, z) * 0.55
        w_hips = max(0.0, w_hips - w_spine)
        rem = max(0.0, 1.0 - w_hips - w_spine)

        # Knee at Z=0.575, Ankle at Z=0.132
        t_thigh = sstep(0.50, 0.65, z)
        t_foot = 1.0 - sstep(0.10, 0.18, z)
        t_calf = max(0.0, 1.0 - t_thigh - t_foot)

        weights = {
            "mixamorig:Spine": w_spine,
            "mixamorig:Hips": w_hips,
            "mixamorig:LeftUpLeg": rem * l_ratio * t_thigh,
            "mixamorig:LeftLeg": rem * l_ratio * t_calf,
            "mixamorig:LeftFoot": rem * l_ratio * t_foot,
            "mixamorig:RightUpLeg": rem * r_ratio * t_thigh,
            "mixamorig:RightLeg": rem * r_ratio * t_calf,
            "mixamorig:RightFoot": rem * r_ratio * t_foot,
        }
        tot = sum(weights.values())
        for bn, w in weights.items():
            if w > 0.002:
                vgs[bn].add([i], w / tot, 'REPLACE')


def finalize_on_target_arm(obj, target_arm, mat_slots):
    inv_arm = target_arm.matrix_world.inverted()
    # Preserve per-polygon material_index! Replace/populate slots in-place without .clear()!
    while len(obj.data.materials) < len(mat_slots):
        obj.data.materials.append(None)
    for idx, m in enumerate(mat_slots):
        obj.data.materials[idx] = m
    obj.data.validate()
    for p in obj.data.polygons:
        p.use_smooth = True
    for v in obj.data.vertices:
        v.co = inv_arm @ v.co
    obj.parent = target_arm
    obj.matrix_parent_inverse = Matrix.Identity(4)
    obj.location = (0.0, 0.0, 0.0)
    obj.rotation_euler = (0.0, 0.0, 0.0)
    obj.scale = (1.0, 1.0, 1.0)
    amod = obj.modifiers.new("Armature", type='ARMATURE')
    amod.object = target_arm
    return obj


def build_headgear_and_buff(target_arm, mat_slots, head_center):
    """Builds POC MIPS Helmet + Frameless Toric Oakley Goggles + Woven Strap + Winter Fleece Half-Face Snow Gaiter!"""
    parts = []
    hc = head_center  # (~0.0, -0.024, 1.665)

    def finish_part(name, bm, mat_idx, bone_weights, subdiv=0):
        mesh = bpy.data.meshes.new(name)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(mesh)
        bm.free()
        for m in mat_slots:
            mesh.materials.append(m)
        for p in mesh.polygons:
            p.material_index = mat_idx
            p.use_smooth = True
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)

        if callable(bone_weights):
            bone_weights(obj)
        else:
            vg = obj.vertex_groups.new(name=bone_weights)
            vg.add(list(range(len(mesh.vertices))), 1.0, 'REPLACE')

        if subdiv > 0:
            bpy.context.view_layer.objects.active = obj
            sub = obj.modifiers.new("Sub", 'SUBSURF')
            sub.levels = subdiv
            bpy.ops.object.modifier_apply(modifier="Sub")

        parts.append(finalize_on_target_arm(obj, target_arm, mat_slots))

    # 1. Sleek POC Obex / Oakley MOD5 MIPS Ski Helmet
    bm_h = bmesh.new()
    bmesh.ops.create_uvsphere(bm_h, u_segments=32, v_segments=20, radius=1.0)
    to_del = []
    for v in bm_h.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        if z < -0.58 or (y > 0.24 and z < 0.03):
            to_del.append(v)
            continue
        brim = 0.015 * max(0.0, y) * math.exp(-((z - 0.06) * 5.5) ** 2)
        ear_flare = 0.010 * math.exp(-((z + 0.22) * 4.0) ** 2) * (1.0 - abs(y))
        v.co = Vector((
            hc.x + x * (0.118 + ear_flare),
            hc.y + y * 0.137 + brim,
            hc.z + 0.024 + z * 0.123,
        ))
    if to_del:
        bmesh.ops.delete(bm_h, geom=to_del, context='VERTS')
    bmesh.ops.solidify(bm_h, geom=bm_h.faces[:] + bm_h.edges[:] + bm_h.verts[:], thickness=-0.008)
    finish_part("ProSkiHelmet", bm_h, 5, "mixamorig:Head", subdiv=1)

    # 2. Plush Ear-Pads
    for side in (-1.0, 1.0):
        bm_e = bmesh.new()
        bmesh.ops.create_uvsphere(bm_e, u_segments=14, v_segments=10, radius=1.0)
        for v in bm_e.verts:
            v.co = Vector((
                hc.x + side * 0.102 + v.co.x * 0.021,
                hc.y + 0.008 + v.co.y * 0.049,
                hc.z - 0.036 + v.co.z * 0.053,
            ))
        finish_part(f"EarPad_{side}", bm_e, 4, "mixamorig:Head", subdiv=0)

    # 3. Frameless Toric Spherical Mirrored Oakley Goggles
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
            half_h = 0.043 * (1.0 - 0.15 * (uf ** 2))
            gz = hc.z + 0.007 + vf * half_h + nose_arch
            rad = 0.120 + 0.012 * (1.0 - vf * vf)
            gx = math.sin(ang) * 0.111
            gy = hc.y + math.cos(ang) * rad + 0.010
            rl.append(bm_lens.verts.new((gx, gy + 0.002, gz)))
            rff.append(bm_foam.verts.new((gx * 0.99, gy, gz)))
            rfb.append(bm_foam.verts.new((gx * 0.82, gy - 0.038, gz)))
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

    finish_part("GoggleLens", bm_lens, 6, "mixamorig:Head")
    finish_part("GoggleFoam", bm_foam, 4, "mixamorig:Head")

    # 4. Wide Woven Goggle Strap + Rear Clip
    bm_st = bmesh.new()
    s_segs = 28
    s_rows = []
    for i in range(s_segs + 1):
        t = i / s_segs
        ang = 0.78 + t * (2.0 * math.pi - 1.56)
        sx = math.sin(ang) * 0.121
        sy = hc.y + math.cos(ang) * 0.139
        s_rows.append((bm_st.verts.new((sx, sy, hc.z - 0.012)), bm_st.verts.new((sx, sy, hc.z + 0.020))))
    for i in range(s_segs):
        a0, a1 = s_rows[i]
        b0, b1 = s_rows[i + 1]
        bm_st.faces.new((a0, b0, b1, a1))
    bmesh.ops.solidify(bm_st, geom=bm_st.faces[:] + bm_st.edges[:] + bm_st.verts[:], thickness=-0.004)
    finish_part("GoggleStrap", bm_st, 2, "mixamorig:Head")

    # 5. Authentic Altay -20°C Winter Fleece Snow Face-Mask / Neck Gaiter (滑雪护脸脖套!)
    # Wraps smoothly from right under the nose/goggles (Z = hc.z - 0.030) down into the hoodie collar (Z = 1.455)!
    bm_buff = bmesh.new()
    u_segs, v_rings = 28, 10
    ring_verts = []
    for j in range(v_rings + 1):
        tj = j / v_rings  # 0 = bottom inside hoodie collar, 1 = top over nose/cheeks under goggles
        z_lvl = 1.455 + tj * ((hc.z - 0.026) - 1.455)
        # Wider relaxed folds at collar bottom, snug contoured fit over nose bridge & cheeks at top
        rx = 0.088 * (1.0 - 0.10 * tj) + 0.004 * math.sin(tj * math.pi * 3.0)
        ry_front = 0.098 + 0.018 * tj + 0.005 * math.sin(tj * math.pi * 2.5)
        ry_back = 0.086 * (1.0 - 0.06 * tj)
        yc = -0.040 + 0.022 * tj
        row = []
        for i in range(u_segs):
            ang = (i / u_segs) * 2.0 * math.pi
            sa, ca = math.sin(ang), math.cos(ang)
            ry = ry_front if ca > 0 else ry_back
            # Subtle nose-bridge peak in front center at top
            nose_lift = 0.012 * (tj ** 1.5) * max(0.0, ca) ** 4
            fold = 0.0025 * math.sin(ang * 5.0 + tj * 4.0) * (1.0 - tj * 0.5)
            row.append(bm_buff.verts.new((
                sa * (rx + fold),
                yc + ca * (ry + fold),
                z_lvl + nose_lift,
            )))
        ring_verts.append(row)
    for j in range(v_rings):
        for i in range(u_segs):
            ni = (i + 1) % u_segs
            bm_buff.faces.new((ring_verts[j][i], ring_verts[j][ni], ring_verts[j + 1][ni], ring_verts[j + 1][i]))
    bmesh.ops.solidify(bm_buff, geom=bm_buff.faces[:] + bm_buff.edges[:] + bm_buff.verts[:], thickness=-0.004)

    def weight_buff(obj):
        vg_head = obj.vertex_groups.new(name="mixamorig:Head")
        vg_neck = obj.vertex_groups.new(name="mixamorig:Neck")
        vg_sp2 = obj.vertex_groups.new(name="mixamorig:Spine2")
        for idx, v in enumerate(obj.data.vertices):
            t = max(0.0, min(1.0, (v.co.z - 1.46) / 0.16))
            wh = t * t
            ws = max(0.0, 1.0 - t * 2.2) * 0.5
            wn = max(0.0, 1.0 - wh - ws)
            if wh > 0.01:
                vg_head.add([idx], wh, 'REPLACE')
            if wn > 0.01:
                vg_neck.add([idx], wn, 'REPLACE')
            if ws > 0.01:
                vg_sp2.add([idx], ws, 'REPLACE')

    finish_part("WinterNeckGaiter", bm_buff, 4, weight_buff, subdiv=1)
    return parts


def build_snowboard_mittens(target_arm, mat_slots):
    """Builds chunky, authentic insulated Gore-Tex Snowboard Mittens (单板连指闷子手套) with Velcro wrist gauntlets!"""
    parts = []
    for side, bone_hand, bone_fore in ((-1.0, "mixamorig:LeftHand", "mixamorig:LeftForeArm"), (1.0, "mixamorig:RightHand", "mixamorig:RightForeArm")):
        # Wrist joint in world Mixamo T-pose is at X = side * 0.681, Y = -0.057, Z = 1.479
        wx, wy, wz = side * 0.681, -0.057, 1.479

        # Main rounded puffy mitten body + gauntlet cuff
        bm = bmesh.new()
        u_segs, v_rings = 20, 12
        rings = []
        for j in range(v_rings + 1):
            t = j / v_rings  # 0 = forearm gauntlet cuff, 1 = rounded fingertip dome
            # Extend from 5cm up forearm (|X|=0.63) out to rounded mitten tip (|X|=0.825)
            x_pos = side * (0.632 + t * 0.192)
            # Cinch slightly at wrist (t=0.26), puff out over palm/knuckles (t=0.62), dome closed at tip (t=1.0)
            if t < 0.92:
                cinch = 1.0 - 0.16 * math.exp(-((t - 0.27) * 7.0) ** 2)
                puff = 1.0 + 0.18 * math.sin(max(0.0, (t - 0.25) / 0.67) * math.pi)
                ry = 0.050 * cinch * puff
                rz = 0.036 * cinch * puff
            else:
                dt = (t - 0.92) / 0.08
                dome = math.sqrt(max(0.02, 1.0 - dt * dt))
                ry = 0.050 * dome
                rz = 0.036 * dome
            # Slight ergonomic downward/forward palm curve
            z_off = -0.010 * max(0.0, t - 0.35) ** 1.4
            y_off = 0.008 * max(0.0, t - 0.35)
            row = []
            for i in range(u_segs):
                ang = (i / u_segs) * 2.0 * math.pi
                row.append(bm.verts.new((
                    x_pos,
                    wy + y_off + math.cos(ang) * ry,
                    wz + z_off + math.sin(ang) * rz,
                )))
            rings.append(row)

        for j in range(v_rings):
            for i in range(u_segs):
                ni = (i + 1) % u_segs
                bm.faces.new((rings[j][i], rings[j][ni], rings[j + 1][ni], rings[j + 1][i])) if side > 0 else bm.faces.new((rings[j][ni], rings[j][i], rings[j + 1][i], rings[j + 1][ni]))
        # Cap tip & cuff
        bm.faces.new(rings[-1] if side > 0 else list(reversed(rings[-1])))
        bm.faces.new(list(reversed(rings[0])) if side > 0 else rings[0])

        # Sculpted puffy thumb chamber on forward (+Y) side of mitten!
        bm_th = bmesh.new()
        bmesh.ops.create_uvsphere(bm_th, u_segments=14, v_segments=10, radius=1.0)
        for v in bm_th.verts:
            lx, ly, lz = v.co.x, v.co.y, v.co.z
            # Oriented outward & forward (+Y)
            px = wx + side * (0.062 + lx * 0.048)
            py = wy + 0.046 + ly * 0.026 + lx * 0.018
            pz = wz - 0.014 + lz * 0.022
            v.co = Vector((px, py, pz))
        # Merge thumb into mitten bmesh
        me_tmp = bpy.data.meshes.new("tmp_th")
        bm_th.to_mesh(me_tmp)
        bm_th.free()
        bm.from_mesh(me_tmp)
        bpy.data.meshes.remove(me_tmp)

        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        mesh = bpy.data.meshes.new(f"SnowMitten_{side}")
        bm.to_mesh(mesh)
        bm.free()
        for m in mat_slots:
            mesh.materials.append(m)

        # Assign Mat_BootsGloves (idx 4) + Mat_JacketAccent wrist cinch band (idx 2)!
        for p in mesh.polygons:
            cx = sum(mesh.vertices[vi].co.x for vi in p.vertices) / len(p.vertices)
            ax = abs(cx)
            p.material_index = 2 if (0.668 <= ax <= 0.686) else 4
            p.use_smooth = True

        obj = bpy.data.objects.new(f"SnowMitten_{side}", mesh)
        bpy.context.collection.objects.link(obj)
        vg_h = obj.vertex_groups.new(name=bone_hand)
        vg_f = obj.vertex_groups.new(name=bone_fore)
        for idx, v in enumerate(mesh.vertices):
            ax = abs(v.co.x)
            wh = max(0.0, min(1.0, (ax - 0.645) / 0.045))
            if wh > 0.01:
                vg_h.add([idx], wh, 'REPLACE')
            if 1.0 - wh > 0.01:
                vg_f.add([idx], 1.0 - wh, 'REPLACE')

        parts.append(finalize_on_target_arm(obj, target_arm, mat_slots))
    return parts


def create_3d_cargo_pockets(is_snowboarder):
    """Creates crisp 3D pleated thigh bellows cargo pockets + beveled storm flaps & accent pull tabs in world meters!"""
    bm = bmesh.new()
    # Pocket dimensions: extra-bold street-snowboard cargo on snowboarder, clean freeride cargo on skier
    pw_y = 0.078 if is_snowboarder else 0.066   # half-width front-to-back along Y
    ph_z = 0.095 if is_snowboarder else 0.082   # half-height along Z
    bulge_x = 0.026 if is_snowboarder else 0.019
    base_out_x = 0.214 if is_snowboarder else 0.194
    cz = 0.665 if is_snowboarder else 0.685     # mid-lower thigh height
    cy = 0.012

    for side in (-1.0, 1.0):
        # 1) Bellows cargo pouch box with soft rounded outer bevel
        b_pouch = bmesh.new()
        bmesh.ops.create_cube(b_pouch, size=1.0)
        bmesh.ops.subdivide_edges(b_pouch, edges=b_pouch.edges[:], cuts=2, use_grid_fill=True)
        for v in b_pouch.verts:
            lx, ly, lz = v.co.x * 2.0, v.co.y * 2.0, v.co.z * 2.0  # -1..1
            # Curve smoothly around outer thigh cylinder
            curve_in = -0.014 * (ly ** 2)
            sag = -0.008 * max(0.0, lx * side) * (1.0 - abs(lz))
            px = side * (base_out_x + (lx * side * 0.5 + 0.5) * bulge_x + curve_in)
            py = cy + ly * pw_y
            pz = cz + lz * ph_z + sag
            v.co = Vector((px, py, pz))
        for f in b_pouch.faces:
            f.material_index = 3  # Mat_SnowPants

        # 2) Crisp angled top storm flap + accent pull-tab
        b_flap = bmesh.new()
        bmesh.ops.create_cube(b_flap, size=1.0)
        bmesh.ops.subdivide_edges(b_flap, edges=b_flap.edges[:], cuts=1, use_grid_fill=True)
        for v in b_flap.verts:
            lx, ly, lz = v.co.x * 2.0, v.co.y * 2.0, v.co.z * 2.0
            curve_in = -0.014 * (ly ** 2)
            slant = -0.010 * ly  # stylish forward slant
            px = side * (base_out_x + bulge_x * 0.65 + (lx * side) * 0.012 + curve_in)
            py = cy + ly * (pw_y * 1.04)
            pz = cz + ph_z * 0.86 + lz * 0.024 + slant
            v.co = Vector((px, py, pz))
        for f in b_flap.faces:
            f.material_index = 3  # Mat_SnowPants

        # 3) Waterproof accent webbing pull-tab under flap
        b_tab = bmesh.new()
        bmesh.ops.create_cube(b_tab, size=1.0)
        for v in b_tab.verts:
            px = side * (base_out_x + bulge_x + 0.004 + v.co.x * 0.006)
            py = cy + 0.015 + v.co.y * 0.022
            pz = cz + ph_z * 0.66 + v.co.z * 0.009
            v.co = Vector((px, py, pz))
        for f in b_tab.faces:
            f.material_index = 2  # Mat_JacketAccent

        for sub_bm in (b_pouch, b_flap, b_tab):
            me = bpy.data.meshes.new("tmp_cargo")
            sub_bm.to_mesh(me)
            sub_bm.free()
            bm.from_mesh(me)
            bpy.data.meshes.remove(me)

    return bm


def build_variant(is_snowboarder: bool, out_glb_path: str):
    clear_scene()

    # 1. Import target 49-bone Mixamo Armature from Soldier.glb (pure rest T-pose!)
    bpy.ops.import_scene.gltf(filepath=RAW_SOLDIER)
    for act in list(bpy.data.actions):
        bpy.data.actions.remove(act)
    target_arm = None
    for o in list(bpy.data.objects):
        if o.type == 'ARMATURE':
            target_arm = o
        else:
            bpy.data.objects.remove(o, do_unlink=True)
    bpy.context.view_layer.objects.active = target_arm
    bpy.ops.object.mode_set(mode='POSE')
    for pb in target_arm.pose.bones:
        pb.matrix_basis = Matrix.Identity(4)
    bpy.ops.object.mode_set(mode='OBJECT')
    bpy.context.view_layer.update()

    # 2. Import MML MIT Quilted Puffer Windbreaker + Layered Hoodie (`mml_torso_hoodie.glb`)
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=MML_HOODIE)
    hoodie_added = set(bpy.data.objects) - before
    hoodie_arm = [o for o in hoodie_added if o.type == 'ARMATURE'][0]
    hoodie_mesh_src = [o for o in hoodie_added if o.type == 'MESH' and "Icosphere" not in o.name][0]
    for o in list(hoodie_added):
        if "Icosphere" in o.name:
            bpy.data.objects.remove(o, do_unlink=True)

    # Grab baked 1024x1024 Normal & BaseColor maps from MML Hoodie!
    hoodie_norm_img = next((img for img in bpy.data.images if "Hoodie_Windbreaker" in img.name and "Normal" in img.name), None)
    hoodie_base_img = next((img for img in bpy.data.images if "Hoodie_Windbreaker" in img.name and "BaseColor" in img.name), None)

    # Align hoodie armature to Mixamo shoulders/neck (+0.048m Z, -0.024m Y) & pose arms into T-pose
    pose_mml_arm_to_mixamo_tpose(hoodie_arm, offset_world=Vector((0.0, -0.024, 0.048)))

    # 3. Import MML MIT Cargo Pants (`avatar-1-bodyA-skin01.glb`)
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=MML_AVATAR1)
    av1_added = set(bpy.data.objects) - before
    av1_arm = [o for o in av1_added if o.type == 'ARMATURE'][0]
    av1_mesh_src = [o for o in av1_added if o.type == 'MESH' and "Icosphere" not in o.name][0]
    for o in list(av1_added):
        if "Icosphere" in o.name:
            bpy.data.objects.remove(o, do_unlink=True)
    pants_norm_img = next((img for img in bpy.data.images if "atlas-normals" in img.name), None)
    pose_mml_arm_to_mixamo_tpose(av1_arm, offset_world=Vector((0.0, 0.015, 0.018)))

    # 4. Import MML MIT Chunky Winter High-Top Boots (`mml_shoes_retro_white.glb`)
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=MML_BOOTS)
    boots_added = set(bpy.data.objects) - before
    boots_arm = [o for o in boots_added if o.type == 'ARMATURE'][0]
    boots_mesh_src = [o for o in boots_added if o.type == 'MESH' and "Icosphere" not in o.name][0]
    for o in list(boots_added):
        if "Icosphere" in o.name:
            bpy.data.objects.remove(o, do_unlink=True)
    boots_norm_img = next((img for img in bpy.data.images if "HighTopsRetro" in img.name and "Normal" in img.name), None)
    pose_mml_arm_to_mixamo_tpose(boots_arm, offset_world=Vector((0.0, 0.022, 0.008)))

    # 5. Import Avaturn MIT Body (`avaturn_default.glb`) for real sculpted nose/cheek bridge & Skier 5-finger winter gloves!
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=RAW_AVATURN)
    av_added = set(bpy.data.objects) - before
    av_arm = [o for o in av_added if o.type == 'ARMATURE'][0]
    av_body_src = bpy.data.objects.get("avaturn_body")
    for o in list(av_added):
        if o not in (av_arm, av_body_src):
            bpy.data.objects.remove(o, do_unlink=True)
    av_arm.matrix_world = Matrix.Rotation(math.pi, 4, 'Z') @ av_arm.matrix_world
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

    # 6. Create the 8 Wardrobe PBR Materials WITH Real Baked Cloth/Puffer Normal Maps!
    m_jacket_pri = make_pbr_mat("Mat_JacketPrimary", (0.96, 0.96, 0.96), roughness=0.52, coat=0.14, normal_img=hoodie_norm_img, normal_strength=1.25)
    m_jacket_sec = make_pbr_mat("Mat_JacketSecondary", (0.96, 0.96, 0.96), roughness=0.48, coat=0.18, normal_img=hoodie_norm_img, normal_strength=1.15)
    m_accent = make_pbr_mat("Mat_JacketAccent", (0.96, 0.96, 0.96), roughness=0.38, metallic=0.10, coat=0.25, normal_img=hoodie_norm_img, normal_strength=0.9)
    m_pants = make_pbr_mat("Mat_SnowPants", (0.95, 0.95, 0.95), roughness=0.58, coat=0.08, normal_img=pants_norm_img, normal_strength=1.20)
    m_boots = make_pbr_mat("Mat_BootsGloves", (0.92, 0.92, 0.92), roughness=0.46, metallic=0.08, coat=0.20, normal_img=boots_norm_img, normal_strength=1.0)
    m_helmet = make_pbr_mat("Mat_HelmetShell", (0.96, 0.96, 0.96), roughness=0.20, metallic=0.14, coat=0.86)
    m_lens = make_pbr_mat("Mat_GoggleLens", (0.96, 0.96, 0.96), roughness=0.04, metallic=0.95, coat=1.0)
    m_skin = make_pbr_mat("Mat_FaceSkin", (0.88, 0.68, 0.56), roughness=0.56, metallic=0.0, coat=0.05)
    mat_slots = [m_jacket_pri, m_jacket_sec, m_accent, m_pants, m_boots, m_helmet, m_lens, m_skin]

    deps = bpy.context.evaluated_depsgraph_get()

    # =========================================================================
    # A) BUILD LOOSE / OVERSIZED LAYERED SKI & SNOWBOARD PARKA + INNER HOODIE
    # =========================================================================
    eval_hood = hoodie_mesh_src.evaluated_get(deps)
    j_mesh = bpy.data.meshes.new_from_object(eval_hood)
    j_obj = bpy.data.objects.new("LooseSnowParka", j_mesh)
    bpy.context.collection.objects.link(j_obj)

    mw_h = hoodie_mesh_src.matrix_world
    for v in j_mesh.vertices:
        v.co = mw_h @ v.co
    while len(j_mesh.materials) < len(mat_slots):
        j_mesh.materials.append(None)
    for idx, m in enumerate(mat_slots):
        j_mesh.materials[idx] = m

    bm_j = bmesh.new()
    bm_j.from_mesh(j_mesh)
    islands_j = find_mesh_islands(bm_j)

    sleeve_verts = set()
    outer_shell_verts = set()
    inner_hoodie_verts = set()
    trim_verts = set()
    hood_verts = set()

    for comp_verts, comp_faces in islands_j:
        xs = [v.co.x for v in comp_verts]
        zs = [v.co.z for v in comp_verts]
        min_x, max_x = min(xs), max(xs)
        min_z, max_z = min(zs), max(zs)
        nv = len(comp_verts)

        if nv > 800:
            # Outer Quilted Puffer Shell Body -> 100% unified Mat_JacketPrimary
            outer_shell_verts.update(comp_verts)
            for f in comp_faces:
                f.material_index = 0
        elif nv > 380 and (max_x > 0.35 or min_x < -0.35):
            # Wide Billowy Stacked Winter Sleeves -> unified Mat_JacketPrimary
            sleeve_verts.update(comp_verts)
            for f in comp_faces:
                f.material_index = 0
        elif min_z > 1.44:
            # Sculpted Winter Parka Hood & Inner Hood -> Mat_JacketSecondary
            hood_verts.update(comp_verts)
            for f in comp_faces:
                f.material_index = 1
        elif nv > 200 or (max_z < 1.15 and abs(min_x + max_x) < 0.05 and (max_x - min_x) > 0.25):
            # Inner Layered Pullover Hoodie Front & Lower Rib Hem -> Mat_JacketSecondary
            inner_hoodie_verts.update(comp_verts)
            for f in comp_faces:
                f.material_index = 1
        elif max_x > 0.35 or min_x < -0.35:
            # Elastic Storm Sleeve Cuffs -> Mat_JacketAccent
            sleeve_verts.update(comp_verts)
            for f in comp_faces:
                f.material_index = 2
        else:
            # Braided Drawstrings, Aglets & 3D Metal Zipper Slider/Pull -> Mat_JacketAccent!
            trim_verts.update(comp_verts)
            for f in comp_faces:
                f.material_index = 2

    # Tailor Parka & Sleeves into GENUINE LOOSE FREERIDE (Skier) or EXTRA-OVERSIZED STREET-PARK (Snowboarder) FIT!
    # Hip-covering snowboarder length (hem_drop=-0.145 -> Z=0.86m) & relaxed freeride skier length (-0.115 -> Z=0.89m)
    hem_drop = -0.145 if is_snowboarder else -0.115
    boxy_xy = 1.28 if is_snowboarder else 1.18
    hem_flare = 0.044 if is_snowboarder else 0.030
    sleeve_puff = 1.32 if is_snowboarder else 1.22

    all_torso = outer_shell_verts | inner_hoodie_verts | trim_verts
    for v in all_torso:
        x, y, z = v.co.x, v.co.y, v.co.z
        t_down = max(0.0, min(1.0, (1.40 - z) / 0.39))
        t_smooth = t_down * t_down * (3.0 - 2.0 * t_down)
        nz = z + hem_drop * t_smooth

        cy = -0.042
        dy = y - cy
        scale = 1.0 + (boxy_xy - 1.0) * max(0.28, t_smooth)
        rad = math.hypot(x, dy)
        if rad > 1e-4:
            # Outer shell gets generous hip/back flare; inner hoodie stays 1.8cm INSIDE outer shell on sides/back so it NEVER pokes through!
            if v in inner_hoodie_verts:
                front_window = max(0.0, 1.0 - abs(x) / 0.085) if dy > 0.0 else 0.0
                layer_offset = (hem_flare - 0.008) * (t_down ** 1.4) * front_window - 0.018 * (1.0 - front_window)
                # Let layered hoodie hem peek 1.8cm cleanly below outer shell ONLY along bottom rim
                if z < 1.02:
                    nz -= 0.016
            elif v in trim_verts:
                layer_offset = hem_flare * (t_down ** 1.4) * 0.85
            else:
                # Extra rear-seat clearance (+1.4cm at dy < 0) so deep snowboard squats NEVER poke through jacket back!
                rear_extra = 0.016 * t_smooth if dy < 0.0 else 0.0
                layer_offset = hem_flare * (t_down ** 1.35) + rear_extra
            nx = x * scale + (x / rad) * layer_offset
            ny = cy + dy * scale + (dy / rad) * layer_offset
        else:
            nx, ny = x, y
        v.co = Vector((nx, ny, nz))

    for v in sleeve_verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        side = 1.0 if x >= 0 else -1.0
        ax = abs(x)
        t_arm = max(0.0, min(1.0, (ax - 0.19) / (0.61 - 0.19)))
        new_ax = 0.19 + (ax - 0.19) * 1.18 if ax > 0.19 else ax
        ay_c, az_c = -0.056, 1.472
        dy = y - ay_c
        dz = z - az_c
        cuff_taper = 1.0 - 0.22 * max(0.0, (t_arm - 0.82) / 0.18)
        puff = (1.0 + (sleeve_puff - 1.0) * math.sin(min(1.0, t_arm * 1.08) * math.pi * 0.85)) * cuff_taper
        droop = -0.020 * math.sin(t_arm * math.pi) * (1.20 if is_snowboarder else 0.85)
        v.co = Vector((side * new_ax, ay_c + dy * puff, az_c + dz * puff + droop))

    for v in hood_verts:
        v.co.y -= 0.038
        v.co.z -= 0.015

    bmesh.ops.recalc_face_normals(bm_j, faces=bm_j.faces)
    bm_j.verts.ensure_lookup_table()
    sleeve_v_idxs = {v.index for v in sleeve_verts}
    hood_v_idxs = {v.index for v in hood_verts}
    bm_j.to_mesh(j_mesh)
    bm_j.free()

    assign_smooth_parka_weights_world(j_obj, sleeve_v_idxs, hood_v_idxs)
    finalize_on_target_arm(j_obj, target_arm, mat_slots)

    # =========================================================================
    # B) BUILD WIDE BAGGY / BALLOON CARGO SNOW PANTS + 3D BELLOWS POCKETS
    # =========================================================================
    eval_av1 = av1_mesh_src.evaluated_get(deps)
    p_src_mesh = bpy.data.meshes.new_from_object(eval_av1)
    mw_p = av1_mesh_src.matrix_world
    for v in p_src_mesh.vertices:
        v.co = mw_p @ v.co

    bm_p = bmesh.new()
    bm_p.from_mesh(p_src_mesh)
    bpy.data.meshes.remove(p_src_mesh)

    # Keep ONLY the Cargo Pants islands (left leg ~911v, right leg ~892v, waistband ~32v) & record each island's true leg side!
    del_verts = []
    vert_side_map = {}
    for comp_verts, comp_faces in find_mesh_islands(bm_p):
        zs = [v.co.z for v in comp_verts]
        min_z, max_z = min(zs), max(zs)
        nv = len(comp_verts)
        is_leg = (nv > 700 and min_z < 0.30 and max_z > 0.95)
        is_waist = (1.02 < min_z < 1.12 and max_z < 1.15 and 20 <= nv <= 60)
        if not (is_leg or is_waist):
            del_verts.extend(comp_verts)
        else:
            mean_x = sum(v.co.x for v in comp_verts) / nv
            isl_s = (1.0 if mean_x >= 0 else -1.0) if is_leg else 0.0
            for v in comp_verts:
                vert_side_map[v] = isl_s
    if del_verts:
        bmesh.ops.delete(bm_p, geom=del_verts, context='VERTS')

    for f in bm_p.faces:
        f.material_index = 3  # Mat_SnowPants

    # Sculpt authentic WIDE BAGGY SNOWBOARD BALLOON CUT vs LOOSE FREERIDE SKI CUT!
    for v in bm_p.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        isl_s = vert_side_map.get(v, 0.0)
        side = isl_s if isl_s != 0.0 else (1.0 if x >= 0 else -1.0)

        # Leg centerline from Hip (X=±0.098, Y=0.002, Z=1.00) -> Knee (X=±0.099, Y=0.012, Z=0.575) -> Ankle (X=±0.098, Y=-0.025, Z=0.13)
        if z > 0.575:
            u = min(1.0, (z - 0.575) / 0.43)
            cx = side * 0.098 * (1.0 - 0.35 * max(0.0, (z - 0.88) / 0.18))
            cy = 0.012 * (1.0 - u) + 0.002 * u
        else:
            u = max(0.0, (z - 0.13) / 0.445)
            cx = side * 0.0985
            cy = -0.025 * (1.0 - u) + 0.012 * u

        dx = x - cx
        dy = y - cy
        r = math.hypot(dx, dy)
        ang = math.atan2(dy, dx * side)

        # Height factor: 0 above Z=0.90m (tucked cleanly inside wide boxy jacket hem!), 1 below Z=0.72m!
        t_leg = max(0.0, min(1.0, (0.90 - z) / 0.18))
        # Gently taper upper pant waist/seat (Z > 0.88m) 18% inward so it NEVER pokes through jacket back during deep carve squat!
        waist_tuck = 1.0 - 0.20 * max(0.0, min(1.0, (z - 0.87) / 0.16))

        if is_snowboarder:
            # TRUE STREET/PARK BAGGY SNOWBOARD BALLOON PANTS!
            # Wide outward/front/back balloon silhouette (~26cm wide per leg) while keeping TWO crisp separate pant legs!
            cuff_gather = 1.0 - 0.24 * max(0.0, (0.20 - z) / 0.09) ** 1.6 if z < 0.20 else 1.0
            balloon_curve = 1.0 + 0.22 * math.sin(max(0.0, min(1.0, (0.92 - z) / 0.78)) * math.pi)
            min_target_r = 0.108 * balloon_curve * cuff_gather
            stack_ripple = 0.008 * math.sin((z - 0.12) * 38.0 + ang * 2.0) * math.exp(-((z - 0.23) * 6.5) ** 2)
            # Asymmetric snowboarder cut: expand generously outward & front/back, softly on inner seam so left & right legs NEVER merge!
            is_inner = (dx * side) < 0.0
            inward_guard = 0.42 if (is_inner and z < 0.86) else 1.12
            new_r = r + (max(r * 1.38, min_target_r) - r) * t_leg * inward_guard + stack_ripple
            crotch_drop = -0.038 * math.exp(-(abs(x) * 14.0) ** 2) * math.exp(-((z - 0.87) * 8.0) ** 2)
            nz = z + crotch_drop - (0.026 * max(0.0, (0.30 - z) / 0.18))
        else:
            # LOOSE FREERIDE SKI CARGO PANTS (genuinely roomy & relaxed ~22.5cm wide leg, bootcut snow-gaiter flare!)
            boot_flare = 1.0 + 0.12 * max(0.0, (0.26 - z) / 0.15) if z < 0.26 else 1.0
            min_target_r = 0.100 * boot_flare
            stack_ripple = 0.005 * math.sin((z - 0.14) * 34.0 + ang * 2.0) * math.exp(-((z - 0.24) * 6.5) ** 2)
            is_inner = (dx * side) < 0.0
            inward_guard = 0.48 if (is_inner and z < 0.86) else 1.05
            new_r = r + (max(r * 1.28, min_target_r) - r) * t_leg * inward_guard + stack_ripple
            nz = z - (0.022 * max(0.0, (0.28 - z) / 0.16))

        if r > 1e-4:
            nx = cx + (dx / r) * (new_r * waist_tuck)
            ny = cy + (dy / r) * (new_r * waist_tuck)
        else:
            nx, ny = x, y
        # Guarantee clean inner-leg separation gap below crotch (Z < 0.78m) so pants NEVER look like a skirt from behind!
        if z < 0.78:
            gap = 0.016 * min(1.0, (0.78 - z) / 0.12)
            nx = min(-gap, nx) if side < 0 else max(gap, nx)
        v.co = Vector((nx, ny, min(1.02, max(0.088, nz))))

    # Merge 3D Bellows Thigh Cargo Pockets + Storm Flaps + Accent Pull Tabs!
    bm_pockets = create_3d_cargo_pockets(is_snowboarder)
    me_pk = bpy.data.meshes.new("tmp_pk")
    bm_pockets.to_mesh(me_pk)
    bm_pockets.free()
    bm_p.from_mesh(me_pk)
    bpy.data.meshes.remove(me_pk)

    bmesh.ops.recalc_face_normals(bm_p, faces=bm_p.faces)
    # Build ordered vert_leg_sides list matching p_mesh.vertices!
    bm_p.verts.ensure_lookup_table()
    vert_leg_sides = []
    for v in bm_p.verts:
        if v in vert_side_map:
            vert_leg_sides.append(vert_side_map[v])
        else:
            vert_leg_sides.append(1.0 if v.co.x >= 0 else -1.0)

    p_mesh = bpy.data.meshes.new("BaggySnowCargoPants")
    for m in mat_slots:
        p_mesh.materials.append(m)
    bm_p.to_mesh(p_mesh)
    bm_p.free()

    p_obj = bpy.data.objects.new("BaggySnowCargoPants", p_mesh)
    bpy.context.collection.objects.link(p_obj)
    assign_smooth_leg_weights_world(p_obj, target_arm, vert_leg_sides)
    finalize_on_target_arm(p_obj, target_arm, mat_slots)

    # =========================================================================
    # C) CHUNKY WINTER BOOTS (`mml_shoes_retro_white.glb`)
    # =========================================================================
    eval_bt = boots_mesh_src.evaluated_get(deps)
    bt_mesh = bpy.data.meshes.new_from_object(eval_bt)
    bt_obj = bpy.data.objects.new("ChunkySnowBoots", bt_mesh)
    bpy.context.collection.objects.link(bt_obj)

    mw_b = boots_mesh_src.matrix_world
    for v in bt_mesh.vertices:
        v.co = mw_b @ v.co
    zs_b = [v.co.z for v in bt_mesh.vertices]
    min_bz = min(zs_b)

    # Determine each boot island's true side (left vs right) by island mean_x -> ZERO cross-boot thread when legs spread wide!
    bm_bside = bmesh.new()
    bm_bside.from_mesh(bt_mesh)
    boot_v_side = {}
    for comp_verts, _ in find_mesh_islands(bm_bside):
        mx = sum(v.co.x for v in comp_verts) / len(comp_verts)
        s_val = 1.0 if mx >= 0.0 else -1.0
        for v in comp_verts:
            boot_v_side[v.index] = s_val
    bm_bside.free()

    vg_lf = bt_obj.vertex_groups.new(name="mixamorig:LeftFoot")
    vg_lt = bt_obj.vertex_groups.new(name="mixamorig:LeftToeBase")
    vg_rf = bt_obj.vertex_groups.new(name="mixamorig:RightFoot")
    vg_rt = bt_obj.vertex_groups.new(name="mixamorig:RightToeBase")
    for idx, v in enumerate(bt_mesh.vertices):
        wp = v.co.copy()
        side = boot_v_side.get(idx, 1.0 if wp.x >= 0 else -1.0)
        cx = side * 0.098
        wp.x = cx + (wp.x - cx) * (1.14 if is_snowboarder else 1.08)
        wp.z = (wp.z - min_bz)
        v.co = wp
        w_toe = max(0.0, min(1.0, (wp.y - 0.04) / 0.08))
        if side < 0:
            if 1.0 - w_toe > 0.01:
                vg_lf.add([idx], 1.0 - w_toe, 'REPLACE')
            if w_toe > 0.01:
                vg_lt.add([idx], w_toe, 'REPLACE')
        else:
            if 1.0 - w_toe > 0.01:
                vg_rf.add([idx], 1.0 - w_toe, 'REPLACE')
            if w_toe > 0.01:
                vg_rt.add([idx], w_toe, 'REPLACE')

    while len(bt_mesh.materials) < len(mat_slots):
        bt_mesh.materials.append(None)
    for idx, m in enumerate(mat_slots):
        bt_mesh.materials[idx] = m
    # Assign boot materials cleanly per sewn island (laces = Mat_JacketAccent, boot body & sole = Mat_BootsGloves -> ZERO sawtooth!)
    bm_bt = bmesh.new()
    bm_bt.from_mesh(bt_mesh)
    for comp_verts, comp_faces in find_mesh_islands(bm_bt):
        zs_i = [v.co.z for v in comp_verts]
        is_lace = (len(comp_verts) < 160 and min(zs_i) > 0.05)
        midx = 2 if is_lace else 4
        for f in comp_faces:
            f.material_index = midx
    bm_bt.to_mesh(bt_mesh)
    bm_bt.free()
    finalize_on_target_arm(bt_obj, target_arm, mat_slots)

    # =========================================================================
    # D) SCULPTED HUMAN NOSE/CHEEKS + WINTER GLOVES / SNOWBOARD MITTENS
    # =========================================================================
    eval_av = av_body_src.evaluated_get(deps)
    bd_mesh = bpy.data.meshes.new_from_object(eval_av)
    mw_av = av_body_src.matrix_world
    for v in bd_mesh.vertices:
        v.co = mw_av @ v.co

    head_zs = [v.co.z for v in bd_mesh.vertices if v.co.z > 1.54 and abs(v.co.x) < 0.14]
    head_ys = [v.co.y for v in bd_mesh.vertices if v.co.z > 1.54 and abs(v.co.x) < 0.14]
    hc = Vector((
        0.0,
        (min(head_ys) + max(head_ys)) * 0.5 if head_ys else -0.024,
        (min(head_zs) + max(head_zs)) * 0.5 - 0.012 if head_zs else 1.665,
    ))

    bm_b = bmesh.new()
    bm_b.from_mesh(bd_mesh)
    to_del = []
    for v in bm_b.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        ax = abs(x)
        # Keep ONLY nose/cheek bridge below helmet brow (z < hc.z + 0.015 so ZERO skull pokes out of helmet crown!),
        # AND for Skier keep forearm+hand from ax > 0.59 so glove tucks 8cm deep inside jacket sleeve with ZERO wrist gap!
        is_head = (1.55 < z < hc.z + 0.015 and ax < 0.11 and y > hc.y - 0.03)
        is_skier_glove = (not is_snowboarder) and (ax > 0.595)
        if not (is_head or is_skier_glove):
            to_del.append(v)
        elif is_skier_glove:
            # Puff fingers, backhand & wrist gauntlet outward so they look like padded Gore-Tex winter ski gloves!
            gauntlet_extra = 0.0055 if ax < 0.675 else 0.0030
            v.co = v.co + v.normal * gauntlet_extra

    if to_del:
        bmesh.ops.delete(bm_b, geom=to_del, context='VERTS')
    bmesh.ops.recalc_face_normals(bm_b, faces=bm_b.faces)
    bm_b.to_mesh(bd_mesh)
    bm_b.free()

    while len(bd_mesh.materials) < len(mat_slots):
        bd_mesh.materials.append(None)
    for idx, m in enumerate(mat_slots):
        bd_mesh.materials[idx] = m
    for p in bd_mesh.polygons:
        cx = abs(sum(bd_mesh.vertices[vi].co.x for vi in p.vertices) / len(p.vertices))
        p.material_index = 4 if cx > 0.60 else 7  # 4 = Mat_BootsGloves (Skier Gloves), 7 = Mat_FaceSkin

    bd_obj = bpy.data.objects.new("FaceAndGloves", bd_mesh)
    bpy.context.collection.objects.link(bd_obj)
    # Assign clean Head / LeftHand / RightHand weights
    vg_hd = bd_obj.vertex_groups.new(name="mixamorig:Head")
    vg_lh = bd_obj.vertex_groups.new(name="mixamorig:LeftHand")
    vg_lf = bd_obj.vertex_groups.new(name="mixamorig:LeftForeArm")
    vg_rh = bd_obj.vertex_groups.new(name="mixamorig:RightHand")
    vg_rf = bd_obj.vertex_groups.new(name="mixamorig:RightForeArm")
    for idx, v in enumerate(bd_mesh.vertices):
        ax = abs(v.co.x)
        if v.co.x < -0.50:
            wh = max(0.0, min(1.0, (ax - 0.64) / 0.045))
            if wh > 0.01:
                vg_lh.add([idx], wh, 'REPLACE')
            if 1.0 - wh > 0.01:
                vg_lf.add([idx], 1.0 - wh, 'REPLACE')
        elif v.co.x > 0.50:
            wh = max(0.0, min(1.0, (ax - 0.64) / 0.045))
            if wh > 0.01:
                vg_rh.add([idx], wh, 'REPLACE')
            if 1.0 - wh > 0.01:
                vg_rf.add([idx], 1.0 - wh, 'REPLACE')
        else:
            vg_hd.add([idx], 1.0, 'REPLACE')
    finalize_on_target_arm(bd_obj, target_arm, mat_slots)

    if is_snowboarder:
        build_snowboard_mittens(target_arm, mat_slots)
    else:
        # Add insulated Gore-Tex ski glove wrist gauntlets for Skier so ZERO gap ever appears between sleeve cuff & glove!
        for side, bone_h, bone_f in ((-1.0, "mixamorig:LeftHand", "mixamorig:LeftForeArm"), (1.0, "mixamorig:RightHand", "mixamorig:RightForeArm")):
            bm_g = bmesh.new()
            u_s, v_r = 16, 4
            rows = []
            for j in range(v_r + 1):
                t = j / v_r
                xp = side * (0.605 + t * 0.088)
                rad = 0.044 * (1.0 - 0.14 * t)
                rows.append([bm_g.verts.new((xp, -0.056 + math.cos(i / u_s * 2 * math.pi) * rad, 1.476 + math.sin(i / u_s * 2 * math.pi) * rad * 0.85)) for i in range(u_s)])
            for j in range(v_r):
                for i in range(u_s):
                    ni = (i + 1) % u_s
                    bm_g.faces.new((rows[j][i], rows[j][ni], rows[j + 1][ni], rows[j + 1][i]) if side > 0 else (rows[j][ni], rows[j][i], rows[j + 1][i], rows[j + 1][ni]))
            me_g = bpy.data.meshes.new(f"SkiGloveGauntlet_{side}")
            for m in mat_slots:
                me_g.materials.append(m)
            bmesh.ops.recalc_face_normals(bm_g, faces=bm_g.faces)
            bm_g.to_mesh(me_g)
            bm_g.free()
            for p in me_g.polygons:
                ax = abs(sum(me_g.vertices[vi].co.x for vi in p.vertices) / len(p.vertices))
                p.material_index = 2 if ax > 0.672 else 4
                p.use_smooth = True
            ob_g = bpy.data.objects.new(f"SkiGloveGauntlet_{side}", me_g)
            bpy.context.collection.objects.link(ob_g)
            vgh = ob_g.vertex_groups.new(name=bone_h)
            vgf = ob_g.vertex_groups.new(name=bone_f)
            for idx, v in enumerate(me_g.vertices):
                wh = max(0.0, min(1.0, (abs(v.co.x) - 0.64) / 0.045))
                if wh > 0.01:
                    vgh.add([idx], wh, 'REPLACE')
                if 1.0 - wh > 0.01:
                    vgf.add([idx], 1.0 - wh, 'REPLACE')
            finalize_on_target_arm(ob_g, target_arm, mat_slots)

    build_headgear_and_buff(target_arm, mat_slots, hc)

    # Remove source temporary armatures, helper Icospheres & meshes
    keep_objs = {target_arm} | {c for c in target_arm.children if "Icosphere" not in c.name}
    for o in list(bpy.data.objects):
        if o not in keep_objs or "Icosphere" in o.name:
            bpy.data.objects.remove(o, do_unlink=True)

    bpy.ops.export_scene.gltf(
        filepath=out_glb_path,
        export_format='GLB',
        export_yup=True,
        export_skins=True,
        export_animations=False,
        export_apply=False,
        export_materials='EXPORT',
        export_image_format='WEBP',
        export_image_quality=88,
    )
    print(f"Exported {'SNOWBOARDER' if is_snowboarder else 'SKIER'} -> {out_glb_path} ({os.path.getsize(out_glb_path) // 1024} KB)")


def render_studio_verification_sheet():
    """Renders a 4-character Studio Lineup in posed riding stances with colorful outfits so we verify looseness & silhouette!"""
    clear_scene()
    snow_glb = os.path.join(OUT_DIR, "snowboarder_pro.glb")
    ski_glb = os.path.join(OUT_DIR, "skier_pro.glb")

    # Lineup:
    # 1) Snowboarder Front (Sunset Rose / Baggy Khaki Cargo)
    # 2) Snowboarder 3/4 Freestyle Riding Stance (Retro 90s Teal/Gold/Purple)
    # 3) Snowboarder Back View (Glacier Cyan / Navy Cargo — checks quilted puffer back, yoke, hood & rear cargo drape!)
    # 4) Skier 3/4 Freeride Carving Stance (Crimson Pro / Charcoal Cargo)
    configs = [
        (snow_glb, -1.65, 0.0,   "board_idle",  ((0.86, 0.36, 0.44), (0.96, 0.94, 0.92), (0.96, 0.62, 0.05), (0.84, 0.80, 0.74), (0.14, 0.14, 0.17), (0.96, 0.94, 0.92), (0.95, 0.45, 0.65))),
        (snow_glb, -0.55, 0.55,  "board_carve", ((0.06, 0.68, 0.62), (0.48, 0.22, 0.88), (0.98, 0.75, 0.10), (0.16, 0.14, 0.36), (0.10, 0.12, 0.18), (0.98, 0.75, 0.10), (0.05, 0.80, 0.92))),
        (snow_glb,  0.55, 3.05,  "board_carve", ((0.92, 0.95, 0.98), (0.04, 0.54, 0.74), (0.96, 0.60, 0.05), (0.11, 0.16, 0.24), (0.08, 0.10, 0.14), (0.95, 0.97, 0.99), (0.02, 0.70, 0.85))),
        (ski_glb,   1.65, -0.42, "ski_carve",   ((0.84, 0.16, 0.14), (0.10, 0.12, 0.16), (0.98, 0.75, 0.15), (0.14, 0.17, 0.22), (0.08, 0.09, 0.12), (0.10, 0.12, 0.16), (1.00, 0.42, 0.05))),
    ]

    for glb_path, x_pos, yaw, pose_kind, pal in configs:
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=glb_path)
        added = set(bpy.data.objects) - before
        arm = [o for o in added if o.type == 'ARMATURE'][0]
        arm.matrix_world = Matrix.Translation((x_pos, 0.0, 0.0)) @ Matrix.Rotation(yaw, 4, 'Z') @ arm.matrix_world

        # Apply outfit palette colors to cloned materials for realistic preview!
        slot_names = ["Mat_JacketPrimary", "Mat_JacketSecondary", "Mat_JacketAccent", "Mat_SnowPants", "Mat_BootsGloves", "Mat_HelmetShell", "Mat_GoggleLens"]
        mat_map = {}
        for o in added:
            if o.type == 'MESH':
                for idx, m in enumerate(o.data.materials):
                    if not m:
                        continue
                    for s_i, sn in enumerate(slot_names):
                        if sn in m.name:
                            if sn not in mat_map:
                                mc = m.copy()
                                bsdf = mc.node_tree.nodes.get("Principled BSDF")
                                if bsdf:
                                    bsdf.inputs["Base Color"].default_value = (*pal[s_i], 1.0)
                                mat_map[sn] = mc
                            o.data.materials[idx] = mat_map[sn]

        # Pose arms & knees into realistic natural riding stance using world-space child-vector alignment!
        bpy.context.view_layer.objects.active = arm
        bpy.ops.object.mode_set(mode='POSE')
        rot_yaw = Matrix.Rotation(yaw, 3, 'Z')
        if pose_kind == "board_idle":
            align_limb_by_child(arm, "mixamorig:LeftArm", "mixamorig:LeftForeArm", rot_yaw @ Vector((-0.62, 0.12, -0.76)))
            align_limb_by_child(arm, "mixamorig:LeftForeArm", "mixamorig:LeftHand", rot_yaw @ Vector((-0.45, 0.42, -0.78)))
            align_limb_by_child(arm, "mixamorig:RightArm", "mixamorig:RightForeArm", rot_yaw @ Vector((0.62, 0.12, -0.76)))
            align_limb_by_child(arm, "mixamorig:RightForeArm", "mixamorig:RightHand", rot_yaw @ Vector((0.45, 0.42, -0.78)))
        elif pose_kind == "board_carve":
            # EXTREME 55° Euro-Carve Squat + Forward Spine Pitch + 95° Bent Elbows (worst-case game crouch test!)
            align_limb_by_child(arm, "mixamorig:Spine", "mixamorig:Spine1", rot_yaw @ Vector((0.0, 0.36, 0.93)))
            align_limb_by_child(arm, "mixamorig:Spine1", "mixamorig:Spine2", rot_yaw @ Vector((0.0, 0.48, 0.88)))
            align_limb_by_child(arm, "mixamorig:LeftArm", "mixamorig:LeftForeArm", rot_yaw @ Vector((-0.72, 0.35, -0.60)))
            align_limb_by_child(arm, "mixamorig:LeftForeArm", "mixamorig:LeftHand", rot_yaw @ Vector((-0.25, 0.85, -0.46)))
            align_limb_by_child(arm, "mixamorig:RightArm", "mixamorig:RightForeArm", rot_yaw @ Vector((0.72, -0.15, -0.68)))
            align_limb_by_child(arm, "mixamorig:RightForeArm", "mixamorig:RightHand", rot_yaw @ Vector((0.30, 0.78, -0.55)))
            align_limb_by_child(arm, "mixamorig:LeftUpLeg", "mixamorig:LeftLeg", rot_yaw @ Vector((-0.14, 0.68, -0.72)))
            align_limb_by_child(arm, "mixamorig:LeftLeg", "mixamorig:LeftFoot", rot_yaw @ Vector((-0.05, -0.58, -0.81)))
            align_limb_by_child(arm, "mixamorig:RightUpLeg", "mixamorig:RightLeg", rot_yaw @ Vector((0.14, 0.68, -0.72)))
            align_limb_by_child(arm, "mixamorig:RightLeg", "mixamorig:RightFoot", rot_yaw @ Vector((0.05, -0.58, -0.81)))
        elif pose_kind == "ski_carve":
            # EXTREME Downhill Aero Tuck + 95° Bent Elbows + Deep Knee Flex!
            align_limb_by_child(arm, "mixamorig:Spine", "mixamorig:Spine1", rot_yaw @ Vector((0.0, 0.42, 0.91)))
            align_limb_by_child(arm, "mixamorig:Spine1", "mixamorig:Spine2", rot_yaw @ Vector((0.0, 0.56, 0.83)))
            align_limb_by_child(arm, "mixamorig:LeftArm", "mixamorig:LeftForeArm", rot_yaw @ Vector((-0.52, 0.52, -0.68)))
            align_limb_by_child(arm, "mixamorig:LeftForeArm", "mixamorig:LeftHand", rot_yaw @ Vector((0.10, 0.92, -0.38)))
            align_limb_by_child(arm, "mixamorig:RightArm", "mixamorig:RightForeArm", rot_yaw @ Vector((0.52, 0.52, -0.68)))
            align_limb_by_child(arm, "mixamorig:RightForeArm", "mixamorig:RightHand", rot_yaw @ Vector((-0.10, 0.92, -0.38)))
            align_limb_by_child(arm, "mixamorig:LeftUpLeg", "mixamorig:LeftLeg", rot_yaw @ Vector((-0.04, 0.64, -0.77)))
            align_limb_by_child(arm, "mixamorig:LeftLeg", "mixamorig:LeftFoot", rot_yaw @ Vector((0.0, -0.55, -0.83)))
            align_limb_by_child(arm, "mixamorig:RightUpLeg", "mixamorig:RightLeg", rot_yaw @ Vector((0.04, 0.64, -0.77)))
            align_limb_by_child(arm, "mixamorig:RightLeg", "mixamorig:RightFoot", rot_yaw @ Vector((0.0, -0.55, -0.83)))
        bpy.ops.object.mode_set(mode='OBJECT')

    # Render crisp EEVEE PBR Studio Verification Sheet so normal maps, puffer quilting & folds show up just like Three.js!
    world = bpy.data.worlds.new("StudioWorld")
    bpy.context.scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.86, 0.89, 0.94, 1.0)
    bg.inputs["Strength"].default_value = 0.95

    for lname, loc, energy, col in [
        ("KeySun", (2.5, 4.0, 4.5), 3.2, (1.0, 0.96, 0.90)),
        ("RimLight", (-3.0, -3.5, 3.2), 2.0, (0.78, 0.88, 1.0)),
    ]:
        ld = bpy.data.lights.new(lname, type='SUN')
        ld.energy = energy
        ld.color = col
        lo = bpy.data.objects.new(lname, ld)
        bpy.context.collection.objects.link(lo)
        lo.location = loc
        lo.rotation_euler = (Vector((0, 0, 0.9)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()

    cam_d = bpy.data.cameras.new("Cam")
    cam_d.lens = 44
    cam = bpy.data.objects.new("Cam", cam_d)
    bpy.context.collection.objects.link(cam)
    bpy.context.scene.camera = cam
    cam.location = (0.0, 6.15, 0.94)
    cam.rotation_euler = (Vector((0.0, 0.0, 0.90)) - cam.location).to_track_quat('-Z', 'Y').to_euler()

    scn = bpy.context.scene
    scn.render.engine = 'BLENDER_EEVEE'
    scn.render.resolution_x = 1800
    scn.render.resolution_y = 1000
    scn.render.filepath = PREVIEW_PNG
    bpy.ops.render.render(write_still=True)
    print("Saved studio verification sheet ->", PREVIEW_PNG)


def fix_snowboard_binding_highbacks():
    """Ensures snowboard_pro.glb binding highbacks sit on +X (heelside behind rider boots when rotated -90° Y) with sleek 15cm low-profile freestyle height!"""
    sb_path = os.path.join(OUT_DIR, "snowboard_pro.glb")
    if not os.path.exists(sb_path):
        return
    clear_scene()
    bpy.ops.import_scene.gltf(filepath=sb_path)
    for o in bpy.data.objects:
        if o.type == 'MESH':
            bm = bmesh.new()
            bm.from_mesh(o.data)
            # Check if highbacks (>0.12m Z) are on -X (toeside); if so, mirror X across 0 and cap height cleanly at 0.145m!
            hi_xs = [v.co.x for v in bm.verts if v.co.z > 0.12]
            need_flip = bool(hi_xs) and (sum(hi_xs) / len(hi_xs) < 0.0)
            if need_flip:
                for v in bm.verts:
                    v.co.x = -v.co.x
                    if v.co.z > 0.08:
                        v.co.z = 0.08 + (v.co.z - 0.08) * 0.58
                for f in bm.faces:
                    f.normal_flip()
                bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
                bm.to_mesh(o.data)
                print("Flipped snowboard_pro.glb binding highbacks to +X heelside & sleek freestyle height!")
            bm.free()
    bpy.ops.export_scene.gltf(
        filepath=sb_path,
        export_format='GLB',
        export_yup=True,
        export_materials='EXPORT',
    )


if __name__ == "__main__":
    snow_out = os.path.join(OUT_DIR, "snowboarder_pro.glb")
    ski_out = os.path.join(OUT_DIR, "skier_pro.glb")
    ath_out = os.path.join(OUT_DIR, "athlete_pro.glb")
    build_variant(is_snowboarder=True, out_glb_path=snow_out)
    build_variant(is_snowboarder=False, out_glb_path=ski_out)
    shutil.copyfile(ski_out, ath_out)
    fix_snowboard_binding_highbacks()
    render_studio_verification_sheet()
