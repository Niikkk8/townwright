# Makes the town's trees. Run with Blender:  blender --background --python scripts/models.py
# Every model here is drawn by this file, so there is nothing to download and nothing to credit.
# Written into assets/tree/.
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


for i, seed in enumerate((3, 11, 27)):
    tree("round-" + "abc"[i], "round", seed)
for i, seed in enumerate((5, 19)):
    tree("pine-" + "ab"[i], "pine", seed)
print("models written")
