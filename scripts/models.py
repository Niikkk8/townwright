# Makes the town's people and trees. Run with Blender:  blender --background --python scripts/models.py
# Every model here is drawn by this file, so there is nothing to download and nothing to credit.
# Written into assets/chr/ (people, with their clips) and assets/tree/.
import math
import os
import random

import bpy
from mathutils import Matrix, Vector, noise

ASSETS = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets")
FPS = 24


def linear(hex_colour):
    def one(v):
        v /= 255
        return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4

    return tuple(one(int(hex_colour[i:i + 2], 16)) for i in (0, 2, 4)) + (1.0,)


def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = FPS


class Shape:
    """Points, faces, and for each face a material; for each point the bone that carries it."""

    def __init__(self):
        self.points, self.faces, self.paint, self.bone = [], [], [], []
        self.paints = []
        self.fine = 1.0

    def mat(self, name, colour):
        for i, (n, _) in enumerate(self.paints):
            if n == name:
                return i
        self.paints.append((name, colour))
        return len(self.paints) - 1

    def add(self, points, faces, paint, bone="root"):
        base = len(self.points)
        self.points += points
        self.bone += [bone] * len(points)
        self.faces += [[base + i for i in f] for f in faces]
        self.paint += [paint] * len(faces)

    # a tube through rings of (z, half width, half depth, x, y), closed at both ends
    def loft(self, rings, paint, bone="root", seg=10):
        seg = max(5, round(seg * self.fine))
        pts, faces = [], []
        for z, rx, ry, x, y in rings:
            for i in range(seg):
                a = 2 * math.pi * i / seg
                pts.append(Vector((x + math.cos(a) * rx, y + math.sin(a) * ry, z)))
        for r in range(len(rings) - 1):
            for i in range(seg):
                j = (i + 1) % seg
                faces.append([r * seg + i, r * seg + j, (r + 1) * seg + j, (r + 1) * seg + i])
        faces.append(list(reversed(range(seg))))
        faces.append([(len(rings) - 1) * seg + i for i in range(seg)])
        if rings[-1][0] < rings[0][0]:  # built from the top down: turn the faces outwards
            faces = [list(reversed(f)) for f in faces]
        self.add(pts, faces, paint, bone)

    def ball(self, centre, radii, paint, bone="root", seg=12, rows=8, keep=None):
        seg, rows = max(4, round(seg * self.fine)), max(3, round(rows * self.fine))
        pts, faces = [], []
        for r in range(rows + 1):
            t = math.pi * r / rows - math.pi / 2
            for i in range(seg):
                a = 2 * math.pi * i / seg
                pts.append(Vector(centre) + Vector((math.cos(t) * math.cos(a) * radii[0], math.cos(t) * math.sin(a) * radii[1], math.sin(t) * radii[2])))
        for r in range(rows):
            for i in range(seg):
                j = (i + 1) % seg
                f = [r * seg + i, r * seg + j, (r + 1) * seg + j, (r + 1) * seg + i]
                if keep is None or keep(sum((pts[k] for k in f), Vector()) / 4 - Vector(centre)):
                    faces.append(f)
        self.add(pts, faces, paint, bone)

    def build(self, name, smooth=True):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([tuple(p) for p in self.points], [], self.faces)
        for n, colour in self.paints:
            m = bpy.data.materials.new(n)
            m.use_nodes = True
            bsdf = m.node_tree.nodes["Principled BSDF"]
            bsdf.inputs["Base Color"].default_value = colour
            bsdf.inputs["Roughness"].default_value = 0.85
            mesh.materials.append(m)
        for poly, p in zip(mesh.polygons, self.paint):
            poly.material_index = p
            poly.use_smooth = smooth
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        return obj


# ---------------------------------------------------------------- people
# Z is up and a person faces -Y, which the export turns into +Z, the way the town walks them.
HIP, KNEE, ANKLE, SHOULDER, ELBOW, NECK = 0.40, 0.22, 0.035, 0.625, 0.475, 0.655
BONES = {
    "root": (None, (0, 0, 0)),
    "hips": ("root", (0, 0, HIP)),
    "chest": ("hips", (0, 0, 0.47)),
    "head": ("chest", (0, 0, NECK)),
    "arm-l": ("chest", (0.125, 0, SHOULDER)),
    "fore-l": ("arm-l", (0.14, 0, ELBOW)),
    "arm-r": ("chest", (-0.125, 0, SHOULDER)),
    "fore-r": ("arm-r", (-0.14, 0, ELBOW)),
    "leg-l": ("hips", (0.055, 0, HIP)),
    "shin-l": ("leg-l", (0.055, 0, KNEE)),
    "leg-r": ("hips", (-0.055, 0, HIP)),
    "shin-r": ("leg-r", (-0.055, 0, KNEE)),
}


def person(name, skin, hair, top, legs, shoes, woman=False, style="short", helmet=None, vest=None):
    clear()
    s = Shape()
    s.fine = 0.62
    mSkin, mHair = s.mat("skin", linear(skin)), s.mat("hair", linear(hair))
    mTop, mLegs, mShoe = s.mat("shirt", linear(top)), s.mat("trousers", linear(legs)), s.mat("shoes", linear(shoes))
    mEye, mBelt = s.mat("eye", linear("262029")), s.mat("belt", linear("3a2e28"))
    wide = 0.092 if woman else 0.108
    waist = 0.066 if woman else 0.080

    # hips and chest
    s.loft([(0.365, 0.082, 0.058, 0, 0), (0.40, 0.090 if woman else 0.086, 0.062, 0, 0), (0.465, waist, 0.052, 0, 0)], mLegs, "hips")
    s.loft([(0.452, waist + 0.004, 0.056, 0, 0), (0.475, waist + 0.004, 0.056, 0, 0)], mBelt, "hips")
    s.loft([(0.465, waist, 0.052, 0, 0), (0.54, wide * 0.86, 0.062 if woman else 0.060, 0, -0.004), (0.60, wide, 0.060, 0, 0),
            (0.632, wide * 0.98, 0.050, 0, 0), (0.652, wide * 0.55, 0.038, 0, 0)], mTop, "chest", 12)
    if vest:
        mVest, mBand = s.mat("vest", linear(vest)), s.mat("band", linear("dfe5e8"))
        s.loft([(0.475, waist + 0.008, 0.062, 0, 0), (0.54, wide * 0.9, 0.070, 0, -0.004), (0.60, wide + 0.006, 0.067, 0, 0), (0.628, wide * 0.9, 0.056, 0, 0)], mVest, "chest", 12)
        s.loft([(0.505, waist + 0.014, 0.069, 0, -0.002), (0.522, waist + 0.018, 0.072, 0, -0.003)], mBand, "chest", 12)

    # neck and head
    s.loft([(0.645, 0.030, 0.030, 0, 0), (0.695, 0.029, 0.029, 0, 0)], mSkin, "head", 8)
    head = Vector((0, -0.004, 0.752))
    s.ball(head, (0.064, 0.068, 0.078), mSkin, "head", 14, 10)
    for x in (-0.024, 0.024):
        s.ball(head + Vector((x, -0.064, 0.006)), (0.008, 0.005, 0.009), mEye, "head", 6, 4)
        s.ball(head + Vector((x, -0.064, 0.027)), (0.015, 0.005, 0.004), mHair, "head", 6, 4)
        s.ball(head + Vector((x * 2.65, 0.004, -0.004)), (0.008, 0.014, 0.019), mSkin, "head", 6, 4)
    s.ball(head + Vector((0, -0.069, -0.012)), (0.009, 0.012, 0.016), mSkin, "head", 6, 4)
    s.ball(head + Vector((0, -0.061, -0.038)), (0.017, 0.006, 0.0045), mBelt, "head", 8, 4)

    # hair: a cap over the top and back of the head, then what hangs from it
    s.ball(head + Vector((0, 0.005, 0.006)), (0.070, 0.076, 0.083), mHair, "head", 18, 12, keep=lambda p: p.z > 0.040 or (p.y > 0.018 and p.z > -0.035))
    if style == "long":
        s.loft([(0.775, 0.070, 0.045, 0, 0.030), (0.71, 0.076, 0.040, 0, 0.040), (0.625, 0.058, 0.022, 0, 0.055)], mHair, "head", 10)
    elif style == "bun":
        s.ball(head + Vector((0, 0.072, 0.030)), (0.036, 0.034, 0.034), mHair, "head", 10, 6)
    elif style == "quiff":
        s.ball(head + Vector((0, -0.028, 0.072)), (0.048, 0.050, 0.028), mHair, "head", 10, 6)
    if helmet:
        mHat = s.mat("helmet", linear(helmet))
        s.ball(head + Vector((0, 0, 0.030)), (0.079, 0.084, 0.068), mHat, "head", 18, 10, keep=lambda p: p.z > 0.004)
        s.loft([(0.780, 0.088, 0.096, 0, -0.008), (0.791, 0.082, 0.088, 0, -0.004)], mHat, "head", 18)

    for side, x in (("l", 1), ("r", -1)):
        # arm: a sleeve to the elbow, then a bare forearm and a hand
        s.ball((x * 0.118, 0, SHOULDER - 0.008), (0.033, 0.035, 0.034), mTop, f"arm-{side}", 10, 6)
        s.loft([(SHOULDER, 0.031, 0.031, x * 0.125, 0), (ELBOW, 0.024, 0.024, x * 0.14, 0)], mTop, f"arm-{side}", 8)
        s.ball((x * 0.14, 0, ELBOW), (0.024, 0.024, 0.024), mTop, f"arm-{side}", 8, 5)
        s.loft([(ELBOW, 0.022, 0.022, x * 0.14, 0), (0.352, 0.015, 0.015, x * 0.148, -0.004)], mSkin, f"fore-{side}", 8)
        s.ball((x * 0.149, -0.005, 0.330), (0.017, 0.022, 0.030), mSkin, f"fore-{side}", 8, 6)
        # leg: thigh, shin and a shoe with a sole
        s.loft([(HIP + 0.012, 0.046, 0.048, x * 0.047, 0), (KNEE, 0.030, 0.032, x * 0.055, 0)], mLegs, f"leg-{side}", 10)
        s.ball((x * 0.055, 0, KNEE), (0.030, 0.032, 0.030), mLegs, f"shin-{side}", 10, 6)
        s.loft([(KNEE, 0.029, 0.031, x * 0.055, 0), (ANKLE + 0.02, 0.021, 0.023, x * 0.055, 0.004)], mLegs, f"shin-{side}", 10)
        s.ball((x * 0.055, -0.020, 0.030), (0.033, 0.062, 0.026), mShoe, f"shin-{side}", 10, 6)
        s.loft([(0.0, 0.034, 0.064, x * 0.055, -0.020), (0.014, 0.034, 0.064, x * 0.055, -0.020)], mBelt, f"shin-{side}", 10)

    body = s.build(name)
    arm = bpy.data.armatures.new("rig")
    rig = bpy.data.objects.new("rig", arm)
    bpy.context.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    for bone, (parent, head_at) in BONES.items():
        b = arm.edit_bones.new(bone)
        b.head = head_at
        b.tail = Vector(head_at) + Vector((0, 0, 0.05))  # all upright, so X swings forwards and back for every one
        if parent:
            b.parent = arm.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    for bone in BONES:
        group = body.vertex_groups.new(name=bone)
        mine = [i for i, b in enumerate(s.bone) if b == bone]
        if mine:
            group.add(mine, 1.0, "REPLACE")
    body.parent = rig
    body.modifiers.new("rig", "ARMATURE").object = rig
    animate(rig)
    export(os.path.join(ASSETS, "chr", name + ".glb"), animated=True)


# Turning about X: a minus swings a hanging limb forwards. Turning about the bone's Z: sideways, away from the body.
def walk(u):
    a = math.sin(u * 2 * math.pi)
    b = math.cos(u * 2 * math.pi)
    return {
        "leg-l": (-0.55 * a, 0, 0), "leg-r": (0.55 * a, 0, 0),
        "shin-l": (0.12 + 0.95 * max(0, b), 0, 0), "shin-r": (0.12 + 0.95 * max(0, -b), 0, 0),
        "arm-l": (0.42 * a, 0, 0), "arm-r": (-0.42 * a, 0, 0),
        "fore-l": (-0.28 - 0.22 * max(0, -a), 0, 0), "fore-r": (-0.28 - 0.22 * max(0, a), 0, 0),
        "chest": (0.06, 0.09 * a, 0), "head": (-0.03, -0.06 * a, 0),
        "hips": ((0, 0, 0), (0, 0.014 * (abs(b) - 0.5), 0)),
    }


def idle(u):
    a = math.sin(u * 2 * math.pi)
    return {
        "chest": (0.02 * a, 0, 0), "head": (-0.015 * a, 0.22 * math.sin(u * 2 * math.pi + 1.4), 0),
        "arm-l": (0.03 * a, 0, 0.04), "arm-r": (0.03 * a, 0, -0.04),
        "fore-l": (-0.14, 0, 0), "fore-r": (-0.14, 0, 0),
        "hips": ((0, 0, 0), (0, 0.004 * a, 0)),
    }


def cheer(u):
    a = math.sin(u * 4 * math.pi)
    return {
        "arm-l": (-2.7 + 0.2 * a, 0, 0.30), "arm-r": (-2.7 - 0.2 * a, 0, -0.30),
        "fore-l": (-0.45 - 0.3 * a, 0, 0), "fore-r": (-0.45 + 0.3 * a, 0, 0),
        "chest": (-0.09, 0, 0), "head": (-0.18, 0, 0),
        "shin-l": (0.2 * max(0, a), 0, 0), "shin-r": (0.2 * max(0, -a), 0, 0),
    }


def work(u):
    a = math.sin(u * 4 * math.pi)
    return {
        "arm-r": (-1.15 - 0.45 * a, 0, -0.05), "fore-r": (-0.85 + 0.55 * a, 0, 0),
        "arm-l": (-0.75, 0, 0.08), "fore-l": (-0.95, 0, 0),
        "chest": (0.13 + 0.03 * a, -0.08, 0), "head": (0.12, 0, 0),
        "leg-l": (-0.12, 0, 0), "shin-l": (0.16, 0, 0), "leg-r": (0.08, 0, 0),
    }


def sit(u):
    a = math.sin(u * 2 * math.pi)
    return {
        "leg-l": (-1.45, 0, 0), "leg-r": (-1.45, 0, 0), "shin-l": (1.45 + 0.06 * a, 0, 0), "shin-r": (1.45 - 0.06 * a, 0, 0),
        "arm-l": (-0.55, 0, 0.06), "arm-r": (-0.55, 0, -0.06), "fore-l": (-0.55, 0, 0), "fore-r": (-0.55, 0, 0),
        "chest": (0.04, 0, 0), "hips": ((0, 0, 0), (0, -0.17, 0)),
    }


# name: the pose at u (0 to 1), and how many frames it takes
CLIPS = {"idle": (idle, 72), "walk": (walk, 24), "emote-yes": (cheer, 24), "interact-right": (work, 24), "sit": (sit, 48)}


def animate(rig):
    rig.animation_data_create()
    for bone in rig.pose.bones:
        bone.rotation_mode = "XYZ"
    for name, (pose, frames) in CLIPS.items():
        action = bpy.data.actions.new(name)
        rig.animation_data.action = action
        for f in range(frames + 1):
            now = pose(f / frames)
            for bone in rig.pose.bones:
                value = now.get(bone.name, (0, 0, 0))
                turn, move = value if isinstance(value[0], tuple) else (value, (0, 0, 0))
                bone.rotation_euler = turn
                bone.location = move  # bone space: its Y is the world's up
                bone.keyframe_insert("rotation_euler", frame=f)
                bone.keyframe_insert("location", frame=f)
        track = rig.animation_data.nla_tracks.new()
        track.name = name
        track.strips.new(name, 0, action)
        rig.animation_data.action = None


def export(path, animated=False):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", export_yup=True, export_animations=animated,
                              export_animation_mode="NLA_TRACKS", export_force_sampling=True, export_texcoords=False)


# ---------------------------------------------------------------- trees
def clump(s, centre, radius, paint, seed, squash=0.85):
    """A lumpy ball of leaves: a rough sphere pushed about by noise."""
    ico = bpy.data.meshes.new("i")
    import bmesh
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0)
    bm.verts.ensure_lookup_table()
    pts = []
    for v in bm.verts:
        d = v.co.normalized()
        k = 1 + 0.42 * noise.noise(d * 2.3 + Vector((seed, seed * 1.7, 0))) + random.uniform(-0.10, 0.10)
        pts.append(Vector(centre) + Vector((d.x, d.y, d.z * squash)) * radius * k)
    faces = [[v.index for v in f.verts] for f in bm.faces]
    bm.free()
    bpy.data.meshes.remove(ico)
    s.add(pts, faces, paint)


def tree(name, kind, seed):
    clear()
    random.seed(seed)
    s = Shape()
    leaf, bark = s.mat("leafsGreen", linear("6fae52")), s.mat("woodBark", linear("8d6246"))
    if kind == "round":
        s.loft([(0.0, 0.075, 0.075, 0, 0), (0.10, 0.048, 0.048, 0, 0), (0.50, 0.030, 0.030, 0.012, 0)], bark, seg=7)
        for i in range(3):
            a = 2.1 * i + seed
            x, y = math.cos(a), math.sin(a)
            s.loft([(0.30 + i * 0.05, 0.020, 0.020, 0, 0), (0.56, 0.010, 0.010, x * 0.15, y * 0.15)], bark, seg=5)
        clump(s, (0, 0, 0.74), 0.27, leaf, seed)
        for i in range(5):
            a = 1.257 * i + seed * 0.7
            clump(s, (math.cos(a) * 0.21, math.sin(a) * 0.21, 0.60 + random.uniform(-0.04, 0.10)), random.uniform(0.15, 0.19), leaf, seed + i)
        clump(s, (0.03, -0.02, 0.93), 0.16, leaf, seed + 9)
    else:
        s.loft([(0.0, 0.055, 0.055, 0, 0), (0.60, 0.020, 0.020, 0, 0)], bark, seg=6)
        tiers = 6
        for t in range(tiers):
            z = 0.22 + t * 0.155
            r = 0.34 * (1 - t / (tiers + 0.6))
            seg = 14
            pts = [Vector((0, 0, z + 0.25 - t * 0.012))]
            for i in range(seg):
                a = 2 * math.pi * i / seg + t * 0.45
                k = (1.0 if i % 2 == 0 else 0.68) * random.uniform(0.88, 1.12)
                pts.append(Vector((math.cos(a) * r * k, math.sin(a) * r * k, z - (0.045 if i % 2 == 0 else 0))))
            faces = [[0, 1 + i, 1 + (i + 1) % seg] for i in range(seg)]
            faces.append(list(reversed(range(1, seg + 1))))
            s.add(pts, faces, leaf)
    s.build(name, smooth=False)
    export(os.path.join(ASSETS, "tree", name + ".glb"))


person("character-male-a", "c98e66", "2b2019", "4a78b0", "35405a", "33261f", style="quiff")
person("character-male-d", "8d5a3c", "17120f", "d9d3c6", "6b5a45", "2a2a30")
person("character-female-b", "e0aa83", "5a3320", "b8504a", "2f3a52", "4a3328", woman=True, style="long")
person("character-female-f", "b0764f", "1d1512", "4f8a6a", "4b4652", "2b2430", woman=True, style="bun")
person("character-worker", "c98e66", "2b2019", "e0784f", "3d4a63", "4a3426", helmet="f0b323", vest="f08a24")
for i, seed in enumerate((3, 11, 27)):
    tree("round-" + "abc"[i], "round", seed)
for i, seed in enumerate((5, 19)):
    tree("pine-" + "ab"[i], "pine", seed)
print("models written")
