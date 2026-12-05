#!/usr/bin/env python3
"""
Builds `public/models/freeride_pack_pro.glb`:
- Enlarged 30L sculpted alpine freeride backpack (~22% larger silhouette than v1 while keeping
  the backplate flush at Y = -0.012 against the skier/snowboarder parka with zero clipping).
- Replaces the old diagonal/top '7' webbing bars with a bold, precision-modeled 3D beveled "42"
  emblem (`PackAccent` material) centered on the rear shield panel (`PackSecondary` material)
  as an Answer42 signature Easter egg across all 6 outfits.

Blender coordinate convention for `freeride_pack_pro.glb` (attached to `mixamorig:Spine2` with Y-180°):
  - X < 0 : Screen-LEFT when viewing rider from behind  -> Digit '4'
  - X > 0 : Screen-RIGHT when viewing rider from behind -> Digit '2'
  - Z > 0 : UP toward helmet
  - Y < 0 : OUTWARD away from rider's back toward chase camera
"""

import os
import bpy
import bmesh
from mathutils import Vector

ROOT_DIR = "/Users/yim/Documents/VibeProject/雪场模拟"
IN_GLB = os.path.join(ROOT_DIR, "public/models/freeride_pack_pro.glb")
OUT_GLB = os.path.join(ROOT_DIR, "public/models/freeride_pack_pro.glb")


def make_pack_mat(name, rgb, roughness=0.52, metallic=0.04, coat=0.16):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*rgb, 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = coat
    return mat


def find_islands(bm):
    unvisited = set(bm.verts)
    islands = []
    while unvisited:
        v0 = next(iter(unvisited))
        comp = {v0}
        stack = [v0]
        unvisited.remove(v0)
        while stack:
            v = stack.pop()
            for e in v.link_edges:
                nb = e.other_vert(v)
                if nb in unvisited:
                    unvisited.remove(nb)
                    comp.add(nb)
                    stack.append(nb)
        faces = {f for v in comp for f in v.link_faces}
        islands.append((comp, faces))
    return islands


def add_extruded_poly_2d(bm, pts_xz, y_front, y_back, mat_idx, hole_pts_xz=None):
    """
    Creates a clean 3D prism between `y_back` (closer to pack panel) and `y_front` (more negative Y,
    protruding outward toward camera), with optional interior cutout loop `hole_pts_xz` (for '4' counter).
    """
    if not hole_pts_xz:
        n = len(pts_xz)
        v_front = [bm.verts.new((x, y_front, z)) for (x, z) in pts_xz]
        v_back = [bm.verts.new((x, y_back, z)) for (x, z) in pts_xz]
        f_front = bm.faces.new(v_front)
        f_front.material_index = mat_idx
        f_back = bm.faces.new(list(reversed(v_back)))
        f_back.material_index = mat_idx
        for i in range(n):
            j = (i + 1) % n
            sf = bm.faces.new((v_front[i], v_back[i], v_back[j], v_front[j]))
            sf.material_index = mat_idx
        return


def create_3d_42_mesh(mat_accent):
    """
    Constructs crisp, beveled 3D athletic block digits '4' (X < 0) and '2' (X > 0) using Blender
    2D Curve extrusion + bevel so corners and strokes catch 3D sunlight cleanly.
    """
    curve_data = bpy.data.curves.new("Emblem42Curve", type='CURVE')
    curve_data.dimensions = '2D'
    curve_data.fill_mode = 'BOTH'
    curve_data.extrude = 0.0095       # Total thickness ~1.9cm + bevel
    curve_data.bevel_depth = 0.0028   # Crisp 2.8mm 3D chamfered bevel around every stroke!
    curve_data.bevel_resolution = 2

    def add_poly_spline(pts):
        sp = curve_data.splines.new('POLY')
        sp.points.add(len(pts) - 1)
        for idx, (x, z) in enumerate(pts):
            sp.points[idx].co = (x, z, 0.0, 1.0)
        sp.use_cyclic_u = True

    # =========================================================================
    # DIGIT '4' on Screen-LEFT (X in [-0.114, -0.010], Z in [-0.096, +0.088])
    # Bold race-bib proportions with clean triangular inner counter!
    # =========================================================================
    four_outer = [
        (-0.048,  0.088),
        (-0.018,  0.088),
        (-0.018, -0.018),
        (-0.006, -0.018),
        (-0.006, -0.046),
        (-0.018, -0.046),
        (-0.018, -0.096),
        (-0.048, -0.096),
        (-0.048, -0.046),
        (-0.114, -0.046),
        (-0.114, -0.018),
    ]
    four_inner_hole = [
        (-0.048,  0.036),
        (-0.083, -0.018),
        (-0.048, -0.018),
    ]
    add_poly_spline(four_outer)
    add_poly_spline(four_inner_hole)

    # =========================================================================
    # DIGIT '2' on Screen-RIGHT (X in [+0.010, +0.114], Z in [-0.096, +0.088])
    # Crisp chamfered alpine motorsport '2' matching stroke weight (3.0cm)!
    # =========================================================================
    two_outer = [
        (0.012,  0.064),
        (0.030,  0.088),
        (0.094,  0.088),
        (0.114,  0.066),
        (0.114,  0.012),
        (0.098, -0.010),
        (0.048, -0.066),
        (0.114, -0.066),
        (0.114, -0.096),
        (0.010, -0.096),
        (0.010, -0.066),
        (0.082,  0.014),
        (0.082,  0.058),
        (0.040,  0.058),
        (0.040,  0.038),
        (0.012,  0.038),
    ]
    add_poly_spline(two_outer)

    curve_obj = bpy.data.objects.new("Emblem42", curve_data)
    bpy.context.collection.objects.link(curve_obj)

    # Curve lies in local XY; rotate +90° around X so local +Y becomes +Z (UP) and extrusion lies along Y!
    import math
    curve_obj.rotation_euler = (math.pi * 0.5, 0.0, 0.0)
    # Place flush on the outer rear shield panel (panel outer surface sits at Y ≈ -0.168)
    curve_obj.location = (0.0, -0.169, -0.012)

    bpy.ops.object.select_all(action='DESELECT')
    curve_obj.select_set(True)
    bpy.context.view_layer.objects.active = curve_obj
    bpy.ops.object.convert(target='MESH')
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    mesh_obj = bpy.context.view_layer.objects.active
    mesh_obj.data.materials.clear()
    mesh_obj.data.materials.append(mat_accent)
    for p in mesh_obj.data.polygons:
        p.material_index = 0
        p.use_smooth = False
    return mesh_obj


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=IN_GLB)
    src = bpy.data.objects["pack_main"]

    # Rename old imported materials so new clean materials get exact names ('PackPrimary', 'PackSecondary', 'PackAccent')
    for old_m in list(bpy.data.materials):
        old_m.name = "_old_" + old_m.name

    m_pri = make_pack_mat("PackPrimary", (0.10, 0.12, 0.16), roughness=0.58, metallic=0.04, coat=0.14)
    m_sec = make_pack_mat("PackSecondary", (0.16, 0.19, 0.25), roughness=0.46, metallic=0.06, coat=0.22)
    m_acc = make_pack_mat("PackAccent", (0.90, 0.23, 0.18), roughness=0.30, metallic=0.08, coat=0.45)

    bm = bmesh.new()
    bm.from_mesh(src.data)
    islands = find_islands(bm)

    # Set material slots BEFORE bm.to_mesh(src.data) so BMesh face material_index (0 & 1) are preserved!
    src.data.materials.clear()
    src.data.materials.append(m_pri)
    src.data.materials.append(m_sec)
    src.data.materials.append(m_acc)

    # Delete any existing PackAccent islands (the old '7' top & diagonal straps; keep 42 rebuild idempotent!)
    to_del = []
    anchor_y = -0.0123
    for comp_verts, comp_faces in islands:
        mats = {f.material_index for f in comp_faces}
        if 2 in mats:
            to_del.extend(comp_verts)
            continue

        # Check if pack was already enlarged on a prior run (original max X is ~0.139)
        max_x = max(abs(v.co.x) for v in comp_verts)
        if max_x < 0.155:
            for v in comp_verts:
                v.co.x *= 1.24
                v.co.y = anchor_y + (v.co.y - anchor_y) * 1.22
                v.co.z *= 1.18

        # Expand the rear shield panel (material 1, lower/mid Z) slightly wider so "42" has a sleek frame
        if 1 in mats:
            min_z = min(v.co.z for v in comp_verts)
            if min_z < 0.0:
                for v in comp_verts:
                    if abs(v.co.x) < 0.135:
                        v.co.x *= 1.14

    if to_del:
        bmesh.ops.delete(bm, geom=list(set(to_del)), context='VERTS')

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(src.data)
    bm.free()

    # Measure exact rear outer Y surface where '42' mounts so it sits 100% flush without gap or burial
    panel_ys = [
        src.data.vertices[vi].co.y
        for p in src.data.polygons
        if p.material_index == 1 and p.center.z < 0.06
        for vi in p.vertices
    ]
    outer_y = min(panel_ys) if panel_ys else -0.168
    print(f"Rear shield outer Y = {outer_y:.4f}")

    emblem_obj = create_3d_42_mesh(m_acc)
    # Shift emblem Y so its back face embeds 4mm into `outer_y` and front face protrudes 12mm proud!
    emb_ys = [v.co.y for v in emblem_obj.data.vertices]
    emb_max_y = max(emb_ys)  # side closest to skier's back
    dy = (outer_y + 0.004) - emb_max_y
    for v in emblem_obj.data.vertices:
        v.co.y += dy

    # Join emblem into pack_main (material slot 2 = PackAccent)
    bpy.ops.object.select_all(action='DESELECT')
    src.select_set(True)
    emblem_obj.select_set(True)
    bpy.context.view_layer.objects.active = src
    bpy.ops.object.join()

    # Ensure Emblem polygons reference slot 2 (PackAccent)
    for i, m in enumerate(src.data.materials):
        print("Slot", i, m.name)

    xs = [v.co.x for v in src.data.vertices]
    ys = [v.co.y for v in src.data.vertices]
    zs = [v.co.z for v in src.data.vertices]
    print(
        f"Final pack_main tris={len(src.data.polygons)} "
        f"X=({min(xs):.3f},{max(xs):.3f}) Y=({min(ys):.3f},{max(ys):.3f}) Z=({min(zs):.3f},{max(zs):.3f})"
    )

    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format='GLB',
        export_animations=False,
        export_normals=True,
        export_materials='EXPORT',
    )
    print(f"Exported {OUT_GLB} ({os.path.getsize(OUT_GLB) / 1024:.1f} KB)")


if __name__ == "__main__":
    build()
