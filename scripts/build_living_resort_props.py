#!/usr/bin/env python3
"""
Blender 5.2 LTS Living Resort Detail Generator:
Builds iconic PistenBully-style Alpine Snowcat Groomer (snowcat.glb).
"""
import os
import math
import bpy

OUT_DIR = "/Users/yim/Documents/VibeProject/雪场模拟/public/models"
os.makedirs(OUT_DIR, exist_ok=True)


def make_mat(name, color, roughness=0.5, metallic=0.0, coat=0.0, emission=None, emission_strength=0.0):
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
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj


def build_snowcat():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    m_red = make_mat("CatRed", (0.82, 0.08, 0.07), roughness=0.24, metallic=0.35, coat=0.85)
    m_dark = make_mat("CatTracks", (0.07, 0.08, 0.09), roughness=0.72, metallic=0.30)
    m_steel = make_mat("CatBlade", (0.45, 0.48, 0.52), roughness=0.35, metallic=0.85)
    m_glass = make_mat("CatGlass", (0.06, 0.12, 0.18), roughness=0.05, metallic=0.92, coat=1.0)
    m_led = make_mat("CatLED", (1.0, 0.92, 0.72), roughness=0.1, emission=(1.0, 0.88, 0.65), emission_strength=3.5)
    m_amber = make_mat("CatBeacon", (1.0, 0.52, 0.04), roughness=0.2, emission=(1.0, 0.45, 0.02), emission_strength=3.2)

    # Wide twin snow-groomer caterpillar tracks
    track_l = create_box("track_l", (1.55, 5.2, 1.05), loc=(-1.45, 0, 0.55), mat=m_dark, bevel=0.18)
    track_r = create_box("track_r", (1.55, 5.2, 1.05), loc=(1.45, 0, 0.55), mat=m_dark, bevel=0.18)
    chassis = create_box("chassis", (2.4, 4.9, 0.9), loc=(0, -0.1, 1.35), mat=m_dark, bevel=0.08)
    engine_deck = create_box("engine", (2.2, 2.7, 1.05), loc=(0, -1.1, 2.15), mat=m_red, bevel=0.12)
    cab_base = create_box("cab_b", (2.35, 2.1, 0.85), loc=(0, 1.25, 2.05), mat=m_red, bevel=0.10)
    cab_glass = create_box("cab_g", (2.22, 1.95, 1.15), loc=(0, 1.32, 2.85), mat=m_glass, bevel=0.08)
    cab_roof = create_box("cab_r", (2.30, 2.05, 0.22), loc=(0, 1.25, 3.48), mat=m_red, bevel=0.06)
    led_bar = create_box("led", (1.75, 0.14, 0.16), loc=(0, 2.30, 3.45), mat=m_led)
    beacon = create_box("beacon", (0.24, 0.24, 0.24), loc=(0, 1.15, 3.70), mat=m_amber, bevel=0.05)

    # Wide curved hydraulic front snow-pushing blade
    blade = create_box("blade", (4.8, 0.22, 1.15), loc=(0, 3.45, 0.72), rot=(0.24, 0, 0), mat=m_steel, bevel=0.04)
    arm_l = create_box("arml", (0.18, 1.4, 0.22), loc=(-1.1, 2.75, 0.82), mat=m_dark)
    arm_r = create_box("armr", (0.18, 1.4, 0.22), loc=(1.1, 2.75, 0.82), mat=m_dark)
    # Rear corduroy snow tiller
    tiller = create_box("tiller", (4.6, 0.95, 0.52), loc=(0, -3.25, 0.35), mat=m_red, bevel=0.08)

    all_parts = [track_l, track_r, chassis, engine_deck, cab_base, cab_glass, cab_roof, led_bar, beacon, blade, arm_l, arm_r, tiller]
    bpy.ops.object.select_all(action='DESELECT')
    for o in all_parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = chassis
    bpy.ops.object.join()

    out_path = os.path.join(OUT_DIR, "snowcat.glb")
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=out_path, export_format='GLB', export_normals=True, export_materials='EXPORT')
    print(f"Exported snowcat.glb ({os.path.getsize(out_path)/1024:.1f} KB)")


if __name__ == "__main__":
    build_snowcat()
