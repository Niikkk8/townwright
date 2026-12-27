# A studio photograph of stage/bot.glb, to judge the model:  blender --background --python scripts/bot-look.py -- out.png
import os
import sys

import bpy
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, "stage", "bot.glb"))
scene = bpy.context.scene
scene.render.engine = "BLENDER_EEVEE_NEXT"
scene.render.resolution_x, scene.render.resolution_y = 1200, 800
scene.world = bpy.data.worlds.new("w")
scene.world.use_nodes = True
bg = scene.world.node_tree.nodes["Background"]
bg.inputs["Color"].default_value = (0.02, 0.025, 0.035, 1)
for o in list(scene.collection.objects):
    if o.parent is None:
        o.rotation_mode = "XYZ"


def aim(o, at):
    o.rotation_euler = (Vector(at) - o.location).to_track_quat("-Z", "Y").to_euler()


def light(at, power, colour, size):
    d = bpy.data.lights.new("l", "AREA")
    d.energy, d.color, d.size = power, colour, size
    o = bpy.data.objects.new("l", d)
    o.location = at
    scene.collection.objects.link(o)
    aim(o, (0, 0, 0.6))


light((-1.6, -2.0, 2.0), 45, (1, 0.96, 0.9), 1.5)
light((2.0, -0.8, 0.8), 14, (0.7, 0.8, 1), 2)
light((0.8, 1.8, 1.6), 60, (0.6, 0.72, 1), 0.8)
cam = bpy.data.cameras.new("c")
cam.lens = 70
c = bpy.data.objects.new("c", cam)
c.location = (1.25, -2.6, 1.05)
scene.collection.objects.link(c)
aim(c, (0, 0, 0.55))
scene.camera = c
scene.render.filepath = sys.argv[sys.argv.index("--") + 1]
bpy.ops.render.render(write_still=True)
