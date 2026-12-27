# Slims the artists' people down for a crowd:  blender --background --python scripts/people.py
# From art/quaternius/ (Quaternius, CC0) into assets/crowd/: one mesh each, fewer triangles, only the clips the town plays.
import os

import bpy

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KEEP = {"Idle_Neutral": "idle", "Idle": "idle", "Walk": "walk", "Wave": "cheer", "Clapping": "cheer", "Interact": "work", "Punch": "work"}
TRIANGLES = 3200

for name in ("business-man", "farmer", "worker", "adventurer", "woman"):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 24
    bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, "art", "quaternius", name + ".glb"))
    rig = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    meshes = [o for o in bpy.data.objects if o.type == "MESH" and any(m.type == "ARMATURE" for m in o.modifiers)]
    for o in [o for o in bpy.data.objects if o.type == "MESH" and o not in meshes]:
        bpy.data.objects.remove(o)
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.join()
    body = bpy.context.view_layer.objects.active
    # weld the split points first, or thinning opens seams
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.remove_doubles(threshold=1e-6)
    bpy.ops.object.mode_set(mode="OBJECT")
    tris = sum(len(p.vertices) - 2 for p in body.data.polygons)
    if tris > TRIANGLES:
        thin = body.modifiers.new("thin", "DECIMATE")
        thin.ratio = TRIANGLES / tris
        bpy.ops.object.modifier_move_to_index(modifier=thin.name, index=0)
        bpy.ops.object.modifier_apply(modifier=thin.name)
    # one clip of each kind, the first name in KEEP that the file has
    found = {}
    for wanted, to in KEEP.items():
        for action in bpy.data.actions:
            short = action.name.split("|")[-1].replace("_CharacterArmature", "").replace("Man_", "").replace("Female_", "")
            if to not in found and (short == wanted or short.startswith(wanted + "_Armature")):
                found[to] = action
    rig.animation_data_create()
    rig.animation_data.action = None
    for track in list(rig.animation_data.nla_tracks):
        rig.animation_data.nla_tracks.remove(track)
    for to, action in found.items():
        track = rig.animation_data.nla_tracks.new()
        track.name = to
        strip = track.strips.new(to, int(action.frame_range[0]), action)
        strip.name = to
    out = os.path.join(ROOT, "assets", "crowd", name + ".glb")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_yup=True, export_animation_mode="NLA_TRACKS",
                              export_force_sampling=True, export_texcoords=False, export_tangents=False)
    print("DONE", name, tris, "->", sum(len(p.vertices) - 2 for p in body.data.polygons), sorted(found))
