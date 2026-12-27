# The agent: a small floating robot.  blender --background --python scripts/bot.py  ->  stage/bot.glb
# Parts keep their names, so the page can move the head and hands and paint the lights in each agent's colour.
import os

import bpy
from mathutils import Vector

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "stage", "bot.glb")
bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name, rgb, rough, metal):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*rgb, 1)
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal
    return m


SHELL = material("shell", (0.72, 0.74, 0.76), 0.28, 0.1)
DARK = material("dark", (0.012, 0.014, 0.02), 0.12, 0.6)
METAL = material("metal", (0.16, 0.17, 0.19), 0.32, 0.9)
GLOW = material("glow", (1.0, 0.35, 0.12), 0.5, 0.0)


def finish(obj, name, mat, parent=None, bevel=0.0, subsurf=0):
    obj.name = name
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    bpy.context.view_layer.objects.active = obj
    if bevel:
        b = obj.modifiers.new("bevel", "BEVEL")
        b.width, b.segments = bevel, 4
        bpy.ops.object.modifier_apply(modifier=b.name)
    if subsurf:
        s = obj.modifiers.new("smooth", "SUBSURF")
        s.levels = subsurf
        bpy.ops.object.modifier_apply(modifier=s.name)
    for p in obj.data.polygons:
        p.use_smooth = True
    if parent:
        obj.parent = parent
        obj.matrix_parent_inverse = parent.matrix_world.inverted()
    return obj


def box(name, at, size, mat, parent=None, bevel=0.05, subsurf=0, taper=1.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at)
    o = bpy.context.object
    for v in o.data.vertices:
        k = taper if v.co.z < 0 else 1.0
        v.co.x *= size[0] * k
        v.co.y *= size[1] * k
        v.co.z *= size[2]
    return finish(o, name, mat, parent, bevel, subsurf)


def ball(name, at, radii, mat, parent=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=18, location=at, radius=1)
    o = bpy.context.object
    for v in o.data.vertices:
        v.co = Vector((v.co.x * radii[0], v.co.y * radii[1], v.co.z * radii[2]))
    return finish(o, name, mat, parent)


def ring(name, at, radius, tube, mat, parent=None):
    bpy.ops.mesh.primitive_torus_add(location=at, major_radius=radius, minor_radius=tube, major_segments=48, minor_segments=10)
    return finish(bpy.context.object, name, mat, parent)


def empty(name, at):
    o = bpy.data.objects.new(name, None)
    o.location = at
    bpy.context.collection.objects.link(o)
    bpy.context.view_layer.update()
    return o


# Z is up, the face looks down -Y (which exports as +Z). About 1.1 tall, feet of the thruster at 0.
head = empty("head", (0, 0, 0.86))
box("skull", (0, 0, 0.86), (0.60, 0.46, 0.42), SHELL, head, bevel=0.17)
box("visor", (0, -0.205, 0.855), (0.46, 0.09, 0.26), DARK, head, bevel=0.042)
for x in (-0.095, 0.095):
    box("eye", (x, -0.256, 0.865), (0.062, 0.012, 0.088), GLOW, head, bevel=0.0055)
for x in (-0.31, 0.31):
    o = ball("ear", (x, 0, 0.86), (0.035, 0.10, 0.10), METAL, head)
    ring("earlight", (x * 1.1, 0, 0.86), 0.052, 0.008, GLOW, head).rotation_euler[1] = 1.5708
ball("neck", (0, 0, 0.625), (0.085, 0.085, 0.05), METAL)
box("body", (0, 0, 0.41), (0.42, 0.32, 0.36), SHELL, bevel=0.12, taper=0.66)
box("chest", (0, -0.158, 0.45), (0.17, 0.035, 0.11), DARK, bevel=0.016)
box("chestlight", (0, -0.178, 0.45), (0.085, 0.008, 0.016), GLOW, bevel=0.003)
ring("collar", (0, 0, 0.583), 0.125, 0.016, GLOW)
ball("hip", (0, 0, 0.21), (0.11, 0.09, 0.055), METAL)
ring("thruster", (0, 0, 0.11), 0.105, 0.022, METAL)
ring("thrustlight", (0, 0, 0.075), 0.085, 0.013, GLOW)
for side, x in (("l", 0.33), ("r", -0.33)):
    hand = empty("hand_" + side, (x, -0.02, 0.40))
    box("mitt", (x, -0.02, 0.40), (0.105, 0.12, 0.16), SHELL, hand, bevel=0.048)
    ring("wrist", (x, -0.02, 0.488), 0.042, 0.013, METAL, hand)
    ball("thumb", (x - (0.052 if x > 0 else -0.052), -0.055, 0.405), (0.024, 0.03, 0.045), SHELL, hand)

bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_yup=True, export_animations=False, export_texcoords=False)
tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.data.objects if o.type == "MESH")
print("DONE", tris, os.path.getsize(OUT))
