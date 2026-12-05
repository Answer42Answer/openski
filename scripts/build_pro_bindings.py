#!/usr/bin/env python3
"""
Blender 5.2 LTS Pro Binding & Equipment Precision Rebuild (V9)
- skis_pro.glb: Twin-tip freeride skis with snug alpine toe/heel bindings, ski brakes,
  exact footbed top at Z=0.030m (Three.js Y=0.030m), boot pocket centered at Y=0.00m.
- snowboard_pro.glb: Directional powder camber snowboard with highback bindings,
  sculpted curved ankle straps & toe cap straps wrapping cleanly over boots,
  exact binding centers at Y=+0.26m (front) and Y=-0.26m (rear), footbed at Z=0.030m!
"""

import os
import math
import bpy
import bmesh

OUT_DIR = "/Users/yim/Documents/VibeProject/雪场模拟/public/models"
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color, roughness=0.45, metallic=0.0, coat=0.0):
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
        mod = obj.modifiers.new(name="Bevel", type='BEVEL')
        mod.width = bevel
        mod.segments = 2
        bpy.ops.object.modifier_apply(modifier="Bevel")
    if mat:
        obj.data.materials.append(mat)
    set_smooth(obj)
    return obj


def join_into(target, extras):
    bpy.ops.object.select_all(action='DESELECT')
    for o in [target] + extras:
        o.select_set(True)
    bpy.context.view_layer.objects.active = target
    bpy.ops.object.join()
    return target


def export_glb(filename):
    path = os.path.join(OUT_DIR, filename)
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format='GLB',
        export_normals=True,
        export_materials='EXPORT',
    )
    print(f"Exported {filename} ({os.path.getsize(path)/1024:.1f} KB)")


def build_single_ski_mesh(name, m_carbon, m_red, m_steel, m_white):
    """Single twin-tip freeride ski facing +Y in Blender (-> -Z in Three.js), footbed at Z=0.030m."""
    mesh = bpy.data.meshes.new(name)
    ski_obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(ski_obj)
    bm = bmesh.new()
    n_len = 28
    ski_len = 1.84
    prev_ring = None
    for i in range(n_len + 1):
        t = i / n_len
        y = (t - 0.46) * ski_len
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
        thick = 0.018 * (1.0 - 0.35 * abs(t - 0.5) * 2.0)
        ring = [
            bm.verts.new((-w, y, z_base)),
            bm.verts.new((w, y, z_base)),
            bm.verts.new((w * 0.90, y, z_base + thick)),
            bm.verts.new((-w * 0.90, y, z_base + thick)),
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

    # Binding plate top sits cleanly at Z = 0.030m, framing boot cleanly between Y = -0.155 .. +0.165
    plate = create_box("plate", (0.078, 0.42, 0.014), loc=(0, 0.0, 0.023), mat=m_steel, bevel=0.003)
    toe_piece = create_box("toe", (0.088, 0.095, 0.052), loc=(0, 0.185, 0.038), mat=m_steel, bevel=0.008)
    toe_wings = create_box("toe_w", (0.105, 0.045, 0.028), loc=(0, 0.155, 0.040), mat=m_red, bevel=0.005)
    heel_piece = create_box("heel", (0.086, 0.115, 0.068), loc=(0, -0.175, 0.045), mat=m_red, bevel=0.008)
    heel_latch = create_box("heel_l", (0.064, 0.065, 0.022), loc=(0, -0.225, 0.068), rot=(-0.38, 0, 0), mat=m_steel, bevel=0.004)
    # Crisp racing topsheet chevron accents
    stripe_r = create_box("stripe_r", (0.054, 0.88, 0.004), loc=(0, 0.24, 0.019), mat=m_red)
    stripe_w = create_box("stripe_w", (0.022, 0.72, 0.005), loc=(0.022, 0.30, 0.020), mat=m_white)
    return join_into(ski_obj, [plate, toe_piece, toe_wings, heel_piece, heel_latch, stripe_r, stripe_w])


def build_skis_pro():
    clear_scene()
    m_carbon = make_mat("SkiCarbon", (0.05, 0.06, 0.08), roughness=0.20, metallic=0.32, coat=0.80)
    m_red = make_mat("SkiSignalRed", (0.86, 0.10, 0.07), roughness=0.25, coat=0.85)
    m_steel = make_mat("BindingSteel", (0.76, 0.79, 0.83), roughness=0.24, metallic=0.88)
    m_white = make_mat("SkiWhite", (0.92, 0.94, 0.96), roughness=0.22, coat=0.80)

    # Local origin at (0,0,0) with ski_L at X=-0.13 and ski_R at X=+0.13, base at Z=0.00m
    ski_l = build_single_ski_mesh("ski_L", m_carbon, m_red, m_steel, m_white)
    ski_l.location = (-0.13, 0, 0.0)
    ski_r = build_single_ski_mesh("ski_R", m_carbon, m_red, m_steel, m_white)
    ski_r.location = (0.13, 0, 0.0)
    export_glb("skis_pro.glb")


def build_snowboard_pro():
    """Directional freeride snowboard with snug dual-strap bindings centered at Y=+0.26m & Y=-0.26m."""
    clear_scene()
    m_carbon = make_mat("BoardCarbon", (0.06, 0.07, 0.09), roughness=0.18, metallic=0.25, coat=0.88)
    m_white = make_mat("BoardWhite", (0.91, 0.93, 0.95), roughness=0.22, coat=0.85)
    m_accent = make_mat("BoardRed", (0.88, 0.14, 0.08), roughness=0.26, coat=0.75)
    m_bind = make_mat("BindingDark", (0.07, 0.08, 0.10), roughness=0.45, metallic=0.22)
    m_buckle = make_mat("BindingMetal", (0.80, 0.82, 0.85), roughness=0.22, metallic=0.90)

    mesh = bpy.data.meshes.new("board")
    obj = bpy.data.objects.new("board", mesh)
    bpy.context.collection.objects.link(obj)
    bm = bmesh.new()
    n_len = 32
    b_len = 1.64
    prev_ring = None
    for i in range(n_len + 1):
        t = i / n_len
        y = (t - 0.48) * b_len
        if t > 0.83:
            u = (t - 0.83) / 0.17
            w = 0.156 * math.sqrt(max(0.02, 1.0 - u * u))
        elif t < 0.15:
            u = (0.15 - t) / 0.15
            w = 0.148 * math.sqrt(max(0.02, 1.0 - u * u))
        else:
            u = (t - 0.5) * 2.0
            w = 0.136 + 0.020 * (u * u)
        z_base = 0.0
        if t > 0.81:
            z_base = 0.108 * (((t - 0.81) / 0.19) ** 2.1)
        elif t < 0.16:
            z_base = 0.078 * (((0.16 - t) / 0.16) ** 2.1)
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

    parts = []
    parts.append(create_box("sw", (0.21, 0.98, 0.004), loc=(0, 0.06, 0.018), mat=m_white))
    parts.append(create_box("sr", (0.055, 1.08, 0.005), loc=(0.04, 0.10, 0.019), mat=m_accent))

    # Build snug realistic snowboard binding assembly (baseplate + heelcup + highback + ankle & toe straps!)
    # Note: In Blender +X = toeside, -X = heelside, +Y = nose (front foot), -Y = tail (rear foot)
    def add_binding(tag, cy, yaw_deg):
        rad = math.radians(yaw_deg)
        c, s = math.cos(rad), math.sin(rad)

        def to_world(lx, ly, lz):
            # Local binding frame: +X = toward toes, -X = toward heel, +Y = lateral across boot
            return (lx * c - ly * s, cy + lx * s + ly * c, lz)

        # Baseplate footbed top at Z = 0.032m
        parts.append(create_box(f"{tag}_base", (0.27, 0.135, 0.022), loc=to_world(0.0, 0.0, 0.024), rot=(0, 0, rad), mat=m_bind, bevel=0.006))
        # Lateral side walls hugging boot sole
        parts.append(create_box(f"{tag}_wallL", (0.20, 0.018, 0.048), loc=to_world(-0.02, 0.066, 0.044), rot=(0, 0, rad), mat=m_bind, bevel=0.004))
        parts.append(create_box(f"{tag}_wallR", (0.20, 0.018, 0.048), loc=to_world(-0.02, -0.066, 0.044), rot=(0, 0, rad), mat=m_bind, bevel=0.004))
        # Curved highback cradling the boot calf at heel (-X = -0.115)
        parts.append(create_box(f"{tag}_hb", (0.026, 0.125, 0.21), loc=to_world(-0.115, 0.0, 0.135), rot=(0, -0.14, rad), mat=m_accent, bevel=0.009))
        # Ankle strap arching cleanly over boot instep (Z = 0.105m) + aluminum ratchet buckle
        parts.append(create_box(f"{tag}_astrap", (0.062, 0.138, 0.024), loc=to_world(-0.015, 0.0, 0.115), rot=(0, 0.35, rad), mat=m_bind, bevel=0.006))
        parts.append(create_box(f"{tag}_abuck", (0.036, 0.022, 0.026), loc=to_world(-0.015, 0.072, 0.092), rot=(0, 0, rad), mat=m_buckle, bevel=0.003))
        # Toe cap strap hugging front of boot (X = +0.095, Z = 0.072)
        parts.append(create_box(f"{tag}_tstrap", (0.045, 0.132, 0.020), loc=to_world(0.088, 0.0, 0.076), rot=(0, 0.25, rad), mat=m_accent, bevel=0.005))

    # Standard freeride duck stance: front +12 deg (nose +Y), rear -10 deg (tail -Y), 52cm stance width!
    add_binding("bf", +0.26, +12.0)
    add_binding("bb", -0.26, -10.0)

    join_into(obj, parts)
    export_glb("snowboard_pro.glb")


if __name__ == "__main__":
    build_skis_pro()
    build_snowboard_pro()
    print("V9 PRO BINDINGS EXPORTED!")
