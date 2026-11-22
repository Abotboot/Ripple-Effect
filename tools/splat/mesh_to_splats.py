"""Bake a textured mesh into a surface Gaussian splat PLY.
blender -b --python tools/splat/mesh_to_splats.py -- <model.gltf> <out.ply> [count]
Jug source: Poly Haven, Plastic Bottle Gallon (CC0), https://polyhaven.com/a/plastic_bottle_gallon."""

import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree

argv = sys.argv[sys.argv.index("--") + 1:]
SRC, OUT = (Path(arg).resolve() for arg in argv[:2])
COUNT = int(argv[2]) if len(argv) > 2 else 200_000
BAKE_SIZE = 2048
SAMPLES = 96
OPACITY = 0.97
SH_C0 = 0.28209479177387814

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(SRC))
scene = bpy.context.scene

meshes = [o for o in scene.objects if o.type == "MESH"]
if not meshes:
    raise ValueError(f"No mesh in {SRC}")
bpy.ops.object.select_all(action="DESELECT")
for o in meshes:
    o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
if len(meshes) > 1:
    bpy.ops.object.join()
obj = bpy.context.view_layer.objects.active
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
mesh = obj.data

# Deepen the scanned neck so the bake captures its shadow.
def recess_jug_bore(mesh):
    co = np.asarray([v.co[:] for v in mesh.vertices], dtype=np.float32)
    base, top = co[:, 2].min(), co[:, 2].max()
    height = top - base
    lip = top - 0.012 * height
    rim = co[(co[:, 0] > (co[:, 0].min() + co[:, 0].max()) / 2) & (co[:, 2] > lip)]
    seed = (rim.min(0) + rim.max(0)) / 2
    seed[2] = top - 0.081 * height

    # Stop the fill below the lip to preserve the exterior thread.
    _, first, welded = np.unique(co, axis=0, return_index=True, return_inverse=True)
    welded = welded.ravel()
    points = co[first]
    neighbors = [[] for _ in points]
    for edge in mesh.edges:
        a, b = welded[list(edge.vertices)]
        if max(points[a, 2], points[b, 2]) < lip:
            neighbors[a].append(b)
            neighbors[b].append(a)
    start = int(np.argmin(np.linalg.norm(points - seed, axis=1)))
    inside = np.zeros(len(points), dtype=bool)
    stack = [start]
    inside[start] = True
    while stack:
        for neighbor in neighbors[stack.pop()]:
            if not inside[neighbor]:
                inside[neighbor] = True
                stack.append(neighbor)
    floor_z = points[inside, 2].min()
    if not 0.06 * height < top - floor_z < 0.12 * height:
        raise ValueError("Could not isolate the scanned neck interior")
    d = np.clip(((top - 0.021 * height) - co[:, 2]) / (0.058 * height), 0, 1)
    co[inside[welded], 2] -= (0.15 * height * d * d * (3 - 2 * d))[inside[welded]]
    mesh.vertices.foreach_set("co", co.ravel())
    mesh.update()
    print("recessed neck interior", int(inside.sum()), "vertices", flush=True)


if obj.name == "plastic_bottle_gallon":
    recess_jug_bore(mesh)

world = bpy.data.worlds.new("sky")
world.use_nodes = True
background = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
background.inputs[0].default_value = (0.74, 0.85, 1.0, 1.0)
background.inputs[1].default_value = 0.65
scene.world = world

size = max(obj.dimensions)
key_data = bpy.data.lights.new("key", "AREA")
key_data.energy = 41.0 * size * size
key_data.size = size * 1.85
key_data.color = (1.0, 0.97, 0.93)
key = bpy.data.objects.new("key", key_data)
scene.collection.objects.link(key)
target = sum((Vector(v) for v in obj.bound_box), Vector()) / 8
key.location = target + size * Vector((-1.55, -1.25, 1.95))
key.rotation_euler = (target - key.location).to_track_quat("-Z", "Y").to_euler()

image = bpy.data.images.new("bake", BAKE_SIZE, BAKE_SIZE, alpha=False, float_buffer=True)
image.colorspace_settings.name = "Non-Color"
for slot in obj.material_slots:
    tree = slot.material.node_tree
    node = tree.nodes.new("ShaderNodeTexImage")
    node.image = image
    for n in tree.nodes:
        n.select = False
    node.select = True
    tree.nodes.active = node

scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = SAMPLES
scene.cycles.use_denoising = False
scene.render.bake.margin = 24
scene.render.bake.use_pass_direct = True
scene.render.bake.use_pass_indirect = True
scene.render.bake.use_pass_color = True
bpy.ops.object.bake(type="DIFFUSE")
print("baked", BAKE_SIZE, flush=True)

pixels = np.empty(BAKE_SIZE * BAKE_SIZE * 4, dtype=np.float32)
image.pixels.foreach_get(pixels)
pixels = pixels.reshape(BAKE_SIZE, BAKE_SIZE, 4)[:, :, :3]

mesh.calc_loop_triangles()
nv, nl, nt = len(mesh.vertices), len(mesh.loops), len(mesh.loop_triangles)
co = np.empty(nv * 3, dtype=np.float32)
mesh.vertices.foreach_get("co", co)
co = co.reshape(nv, 3)
tri_v = np.empty(nt * 3, dtype=np.int32)
mesh.loop_triangles.foreach_get("vertices", tri_v)
tri_v = tri_v.reshape(nt, 3)
tri_l = np.empty(nt * 3, dtype=np.int32)
mesh.loop_triangles.foreach_get("loops", tri_l)
tri_l = tri_l.reshape(nt, 3)
uv = np.empty(nl * 2, dtype=np.float32)
mesh.uv_layers.active.data.foreach_get("uv", uv)
uv = uv.reshape(nl, 2)
normals = np.empty(nl * 3, dtype=np.float32)
mesh.corner_normals.foreach_get("vector", normals)
normals = normals.reshape(nl, 3)

p0, p1, p2 = co[tri_v[:, 0]], co[tri_v[:, 1]], co[tri_v[:, 2]]
cross = np.cross(p1 - p0, p2 - p0)
area = 0.5 * np.linalg.norm(cross, axis=1)
total = float(area.sum())

rng = np.random.default_rng(7)
over = COUNT * 12
tri = rng.choice(nt, size=over, p=area / total)
r1, r2 = np.sqrt(rng.random(over, dtype=np.float32)), rng.random(over, dtype=np.float32)
w = np.stack([1 - r1, r1 * (1 - r2), r1 * r2], axis=1)


def blend(values, index):
    picked = values[index[tri]]
    return (picked * w[:, :, None]).sum(axis=1)


probes = blend(co, tri_v)
probe_uv = blend(uv, tri_l)
offsets = probes - co.min(axis=0)


def cell_keys(cell):
    xyz = (offsets / cell).astype(np.int32)
    _, ny, nz = xyz.max(axis=0) + 1
    return (xyz[:, 0].astype(np.int64) * ny + xyz[:, 1]) * nz + xyz[:, 2]


# Blur bake variation so Cycles noise does not attract extra samples.
base_count = max(1, round(0.72 * COUNT))
low, high = 0.3, 3.0
for _ in range(16):
    mid = (low + high) / 2
    keys = cell_keys(math.sqrt(total / base_count) * mid)
    if np.unique(keys).size > base_count:
        low = mid
    else:
        high = mid
_, keep = np.unique(keys, return_index=True)

side = BAKE_SIZE // 4
small = np.sqrt(np.maximum(pixels.reshape(side, 4, side, 4, 3).mean(axis=(1, 3)), 0))
contrast = np.zeros((side, side), dtype=np.float32)
for axis in (0, 1):
    change = np.abs(np.roll(small, 1, axis) - np.roll(small, -1, axis)).max(axis=2)
    contrast = np.maximum(contrast, change)
tx, ty = ((probe_uv % 1.0) * side).astype(np.int32).T
weights = np.clip(contrast[ty, tx], 0.002, 0.17).astype(np.float64) ** 2
if obj.name == "plastic_bottle_gallon":
    # The helices need coverage even where both sides have similar colours.
    thread = ((probes[:, 0] > (co[:, 0].min() + co[:, 0].max()) / 2) &
              (probes[:, 2] > co[:, 2].max() - 0.1 * size))
    weights[thread] += 0.004
weights[keep] = 0
extra = rng.choice(over, size=COUNT - len(keep), replace=False, p=weights / weights.sum())
keep = np.concatenate((keep, extra))


def surface_tree(points):
    tree = KDTree(len(points))
    for i, point in enumerate(points):
        tree.insert(point, i)
    tree.balance()
    return tree


# Ignore opposing faces to preserve the lip and thread crests.
face_normals = cross / np.maximum(2 * area[:, None], 1e-15)
for _ in range(2):
    tree = surface_tree(probes[keep])
    owners = np.fromiter((tree.find(p)[1] for p in probes), np.int32, count=over)
    same_face = (face_normals[tri] * face_normals[tri[keep[owners]]]).sum(axis=1) > 0.15
    nearest = owners[same_face]
    candidates = probes[same_face]
    counts = np.bincount(nearest, minlength=len(keep))
    centroids = np.column_stack([np.bincount(nearest, weights=c, minlength=len(keep))
                                 for c in candidates.T]) / counts[:, None]
    dist = np.square(candidates - centroids[nearest]).sum(axis=1)
    best = np.full(len(keep), np.inf)
    np.minimum.at(best, nearest, dist)
    chosen = dist == best[nearest]
    keep[nearest[chosen]] = np.flatnonzero(same_face)[chosen]

keep = keep[np.argsort(keys[keep], kind="stable")]
pos = probes[keep]
tri, w = tri[keep], w[keep]
nor = blend(normals, tri_l)
tex = probe_uv[keep]
n = len(pos)
spacing = math.sqrt(total / n)
print("splats", n, "area", round(total, 5), "spacing", round(spacing, 6))

x = np.clip(tex[:, 0] % 1.0 * BAKE_SIZE - 0.5, 0, BAKE_SIZE - 1.001)
y = np.clip(tex[:, 1] % 1.0 * BAKE_SIZE - 0.5, 0, BAKE_SIZE - 1.001)
x0, y0 = x.astype(np.int32), y.astype(np.int32)
fx, fy = (x - x0)[:, None], (y - y0)[:, None]
lin = (pixels[y0, x0] * (1 - fx) * (1 - fy) + pixels[y0, x0 + 1] * fx * (1 - fy)
       + pixels[y0 + 1, x0] * (1 - fx) * fy + pixels[y0 + 1, x0 + 1] * fx * fy)
lin = np.clip(lin, 0.0, 1.0)
srgb = np.where(lin <= 0.0031308, lin * 12.92, 1.055 * np.power(lin, 1 / 2.4) - 0.055)

pos = np.stack([pos[:, 0], pos[:, 2], -pos[:, 1]], axis=1).astype(np.float64)
nor = np.stack([nor[:, 0], nor[:, 2], -nor[:, 1]], axis=1)
nor /= np.maximum(np.linalg.norm(nor, axis=1, keepdims=True), 1e-8)
lo, hi = pos.min(axis=0), pos.max(axis=0)
unit = 1.0 / float(hi[1] - lo[1])
pos = (pos - (lo + hi) / 2) * unit
spacing *= unit
print("bounds", pos.min(axis=0).round(6), pos.max(axis=0).round(6))

# Offset contrast lost where neighbouring Gaussians overlap.
tree = surface_tree(pos)
neighbors = np.asarray([[j for _, j, _ in tree.find_n(p, min(16, n))]
                        for p in pos], dtype=np.int32)
dist2 = np.square(pos[neighbors] - pos[:, None]).sum(axis=2)
alignment = (nor[neighbors] * nor[:, None]).sum(axis=2)
radii2 = np.sort(np.where(alignment > 0.25, dist2, np.inf), axis=1)
rank = np.clip(np.isfinite(radii2).sum(axis=1) - 1, 0, min(8, n - 1))
area_per_site = radii2[np.arange(n), rank] * np.pi / np.maximum(rank, 1)
area_per_site[rank == 0] = spacing ** 2
pitch = np.sqrt(area_per_site / area_per_site.mean()) * spacing
pitch = np.clip(pitch, 0.32 * spacing, 1.65 * spacing)
near_weight = np.exp(-dist2 / (2 * pitch[:, None] ** 2)) * np.maximum(alignment, 0) ** 4
smooth = (srgb[neighbors] * near_weight[:, :, None]).sum(axis=1) / near_weight.sum(axis=1)[:, None]
srgb = np.clip(srgb + np.clip(0.9 * (srgb - smooth), -0.065, 0.065), 0, 1)

# One layer, with a finite normal axis for grazing-angle coverage.
sigma = 0.72 * pitch
scale = np.log(sigma[:, None] * np.array([1, 1, 0.135]))
# Shortest rotation taking +Z onto the normal (w, x, y, z).
quat = np.stack([1.0 + nor[:, 2], -nor[:, 1], nor[:, 0], np.zeros(n, dtype=np.float32)], axis=1)
flipped = quat[:, 0] < 1e-6
quat[flipped] = (0.0, 1.0, 0.0, 0.0)
quat /= np.linalg.norm(quat, axis=1, keepdims=True)

fields = ["x", "y", "z", "nx", "ny", "nz", "f_dc_0", "f_dc_1", "f_dc_2", "opacity",
          "scale_0", "scale_1", "scale_2", "rot_0", "rot_1", "rot_2", "rot_3"]
data = np.empty((n, len(fields)), dtype="<f4")
data[:, 0:3] = pos
data[:, 3:6] = nor
data[:, 6:9] = (srgb - 0.5) / SH_C0
data[:, 9] = math.log(OPACITY / (1 - OPACITY))
data[:, 10:13] = scale
data[:, 13:17] = quat
header = "ply\nformat binary_little_endian 1.0\nelement vertex %d\n" % n
header += "".join("property float %s\n" % f for f in fields) + "end_header\n"
OUT.parent.mkdir(parents=True, exist_ok=True)
with open(OUT, "wb") as handle:
    handle.write(header.encode("ascii"))
    handle.write(data.tobytes())
print("wrote", OUT, n)
