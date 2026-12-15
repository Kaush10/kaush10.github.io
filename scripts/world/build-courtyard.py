"""Run from repo root: blender -b -t 4 -P scripts/world/build-courtyard.py
Uses Blender 5.3's bundled numpy and npx gltfpack for EXT_meshopt_compression.
Coordinates in the drawing functions are Three's (right, up, toward viewer).
"""

import random
import subprocess
import tempfile
from math import cos, sin, pi, tau
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

out = Path.cwd() / "public/world"
out.mkdir(exist_ok=True, parents=True)
random.seed(406)
rand = random.uniform
pick = random.choice
bpy.ops.wm.read_factory_settings(use_empty=True)


def bake(name, pixels):
    height, width = pixels.shape
    image = bpy.data.images.new(name, width=width, height=height, alpha=False)
    image.colorspace_settings.name = "Non-Color"
    rgba = np.ones((height, width, 4), dtype=np.float32)
    rgba[:, :, :3] = pixels[:, :, None]
    image.pixels.foreach_set(rgba.ravel())
    image.filepath_raw = str(out / (name + ".png"))
    image.file_format = "PNG"
    image.save()


# Tileable dry brush. Each dab carries streaks of pigment along its long axis.
rng = np.random.default_rng(406)
paint = rng.normal(0.55, 0.023, (512, 512))
for i in range(4700):
    x, y = rng.integers(512, size=2)
    w = int(rand(3, 58))
    h = int(rand(1, 11))
    dx, dy = np.meshgrid(np.arange(-w, w), np.arange(-h, h))
    mask = (dx / w) ** 2 + (dy / h) ** 2 < rng.uniform(0.65, 1.2, (2 * h, 1))
    paint[(y + dy) % 512, (x + dx) % 512] += mask * rand(-0.07, 0.07)
bake("gouache", np.clip(paint, 0, 1))

# Integrate soft contact shadows of the shelf, player, jacket, book and tea on the slab.
z, x = np.mgrid[-0.63:0.63:192j, -2.06:2.06:512j]
ao = np.ones_like(x)
for cx, cz, w, d in [
    (-1.48, -0.15, 0.47, 0.29),
    (-0.32, 0.08, 0.59, 0.365),
    (-0.62, -0.43, 0.32, 0.04),
    (0.97, 0.09, 0.54, 0.365),
    (1.73, -0.32, 0.11, 0.11),
]:
    distance = np.hypot(np.maximum(abs(x - cx) - w, 0), np.maximum(abs(z - cz) - d, 0))
    ao *= 1 - 0.44 * np.exp(-distance * 18)
bake("contact", ao)


def rgb(hexcode):
    return Vector(tuple(bytes.fromhex(hexcode))) / 255


class Batch:
    def __init__(self, name):
        self.name = name
        self.points, self.faces, self.colors = [], [], []

    def face(self, points, color, shade=1):
        start = len(self.points)
        self.faces.append(tuple(range(start, start + len(points))))
        for x, y, z in points:
            self.points.append((x, -z, y))
            self.colors.append((*((rgb(color) if isinstance(color, str) else color) * shade), 1))

    def finish(self):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.points, [], self.faces)
        colors = mesh.color_attributes.new(name="Pigment", type="FLOAT_COLOR", domain="POINT")
        colors.data.foreach_set("color", np.asarray(self.colors, dtype=np.float32).ravel())
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.collection.objects.link(obj)


studio, table, player, games, desk, garden, foliage, light, trim = batches = [
    Batch(n) for n in ("Studio", "Table", "Turntable", "Games", "Desk", "Garden", "Wind", "Lantern", "Trim")
]


def slab(group, x, y, z, w, h, d, color, bevel=0.012):
    a, b = w / 2, d / 2
    r = min(bevel, a * 0.4, b * 0.4, h * 0.35)
    rim = [(-a + r, b), (a - r, b), (a, b - r), (a, -b + r), (a - r, -b), (-a + r, -b), (-a, -b + r), (-a, b - r)]
    layers = [
        [(x + u * s, y + v, z + t * q) for u, t in rim]
        for v, s, q in [(-h / 2, 1, 1), (h / 2 - r, 1, 1), (h / 2, 1 - r / a, 1 - r / b)]
    ]
    group.face(layers[0][::-1], color, 0.58)
    for i in range(8):
        for j in (0, 1):
            lo, hi = layers[j : j + 2]
            group.face([lo[i - 1], lo[i], hi[i], hi[i - 1]], color, 1.14 if j else 0.82)
    group.face(layers[-1], color)


def lathe(group, x, y, z, profile, color, count=16, lean=0, rough=0):
    rings = []
    radii = [rand(1 - rough, 1 + rough) for _ in range(count)]
    for height, radius in profile:
        rings.append(
            [
                (
                    x + lean * height + radius * r * cos(i * tau / count),
                    y + height,
                    z + radius * r * sin(i * tau / count),
                )
                for i, r in enumerate(radii)
            ]
        )
    for i in range(count):
        shade = rand(0.94, 1.06)
        for a, b in zip(rings, rings[1:]):
            group.face([a[i - 1], b[i - 1], b[i], a[i]], color, shade)
    group.face(rings[-1][::-1], color, 1.06)


def rod(group, start, end, r, color, sides=8):
    a, b = Vector(start), Vector(end)
    axis = (a - b).normalized()
    u = axis.orthogonal().normalized() * r
    v = axis.cross(u)
    ring = [u * cos(i * tau / sides) + v * sin(i * tau / sides) for i in range(sides)]
    for i, p in enumerate(ring):
        q = ring[i - 1]
        group.face([a + q, a + p, b + p, b + q], color)
    group.face([b + p for p in ring], color)


def leaf(group, start, delta, width, color):
    a, d = Vector(start), Vector(delta)
    b = a + d * 0.43 + Vector((0, d.length * 0.14, 0))
    w = Vector((d.y, -d.x, d.z * 0.4)).normalized() * width
    group.face([a, b + w, a + d, b - w], color)


# Overhang joinery, fascia, rafters, floor and low writing table.
wood = ["935135", "aa6340", "ab6138", "bc7547", "995332"]
for i in range(21):
    slab(studio, 0, -0.065, -1.26 + i * 0.323, 10, 0.13, 0.32, pick(wood))
for x in [-2.65, 2.65, -4.5, 4.5]:
    slab(studio, x, 1.53, -1.16, 0.23, 3.1, 0.23, "88442d", 0.025)
    for y, s in [(0.12, 0.31), (0.27, 0.268), (2.48, 0.27), (2.62, 0.35), (2.78, 0.55)]:
        slab(studio, x, y, -1.16, s, 0.13, s, "572d26")
    for sign in [-1, 1]:
        rod(studio, (x, 2.23, -1.16), (x + sign * 0.65, 2.81, -1.16), 0.072, "693726")
slab(studio, 0, 2.81, -1.16, 12, 0.27, 0.27, "7e4028")
slab(studio, 0, 2.96, -1.16, 12, 0.05, 0.32, "d89454")
slab(studio, 0, 3.29, 1.4, 12, 0.15, 7, "66301e")
for i in range(-21, 22):
    slab(studio, i * 0.287, 3.095, 1.38, 0.135, 0.22, 7, pick(wood))
    rod(studio, (i * 0.287, 3.36, 4), (i * 0.287, 3.36, -2.2), 0.125, "485553")
for x in [-1.77, 1.77]:
    for z in [-0.43, 0.43]:
        slab(studio, x, 0.36, z, 0.16, 0.72, 0.16, "7f3820")
slab(studio, 0, 0.615, 0, 3.78, 0.17, 1.04, "642e22")
slab(table, 0, 0.74, 0, 4.12, 0.12, 1.26, "c27a48", 0.03)
slab(studio, 0, 0.723, 0.633, 3.98, 0.008, 0.003, "edb072")

# Hanging ribbed washi lamp with a knotted tassel.
for x, z in [(-1.9, -0.78), (3.18, -0.72)]:
    rod(studio, (x, 2.35, z), (x, 3.12, z), 0.012, "352225")

    def lamp(t):
        return 0.105 + 0.115 * (sin(pi * t) ** 0.58)

    lathe(light, x, 1.85, z, [(i * 0.025, lamp(i / 20)) for i in range(21)], "ffcc75", 32)
    for i in range(21):
        r = lamp(i / 20) + 0.004
        lathe(trim, x, 1.85 + i * 0.025, z, [(0, r), (0.005, r)], "b65326", 32)
    for y in [1.81, 2.35]:
        lathe(trim, x, y, z, [(0, 0.117), (0.045, 0.117)], "47201b")
    lathe(trim, x, 1.6, z, [(0, 0.031), (0.15, 0.012), (0.18, 0.032), (0.21, 0.012)], "ba3821")

# Walnut turntable, brushed brass, tonearm, dials, sleeve.
slab(player, -0.32, 0.894, 0.08, 1.2, 0.168, 0.75, "94422b", 0.03)
slab(player, -0.32, 0.981, 0.08, 1.18, 0.022, 0.73, "ebbb77")
slab(player, -0.32, 0.995, 0.08, 1.16, 0.016, 0.71, "413935")
for y, r, color in [(1, 0.347, "24232a"), (1.038, 0.346, "d5af77"), (1.048, 0.337, "20202b")]:
    lathe(player, -0.49, y, 0.08, [(0, r), (0.012, r)], color, 80)
lathe(player, -0.49, 1.063, 0.08, [(0, 0.012), (0.033, 0.009)], "ebc77c")
for x, z, r, h in [(0.124, -0.137, 0.077, 0.118), (0.138, 0.335, 0.053, 0.049), (0.01, 0.34, 0.034, 0.035)]:
    lathe(player, x, 1.003, z, [(0, r), (0.012, r), (0.016, r * 0.84), (h, r * 0.84)], "cda06d", 32)
    lathe(player, x, 1.004 + h, z, [(0, r * 0.7), (0.002, r * 0.7)], "3d3836", 32)
for x, z, r in [(0.138, 0.335, 0.053), (0.01, 0.34, 0.034)]:
    for i in range(14):
        a = tau * i / 18 + 2.5
        rod(
            player,
            (x + cos(a) * (r + 0.009), 1.006, z + sin(a) * (r + 0.009)),
            (x + cos(a) * (r + 0.019), 1.006, z + sin(a) * (r + 0.019)),
            0.0017,
            "d2b285",
            5,
        )
rod(player, (0.18, 1.13, -0.246), (-0.078, 1.106, 0.235), 0.014, "f6db9c", 12)
rod(player, (-0.078, 1.106, 0.235), (-0.146, 1.104, 0.283), 0.014, "f6db9c")
slab(player, -0.143, 1.094, 0.28, 0.071, 0.044, 0.055, "1c2228")
lathe(light, -0.866, 1.003, 0.36, [(0, 0.014), (0.009, 0.014)], "ff9944")
slab(player, -0.621, 1.14, -0.45, 0.68, 0.68, 0.033, "dfad80")
# Case fronts are printed from games.json in the browser.
for y in [0.845, 1.44]:
    slab(games, -1.48, y, -0.15, 1, 0.09, 0.58, "864228")
for x in [-1.95, -1.01]:
    slab(games, x, 1.14, -0.15, 0.058, 0.57, 0.56, "a96136")
slab(games, -1.48, 1.14, -0.402, 0.92, 0.55, 0.04, "462929")
for x in [-1.77, -1.48, -1.19]:
    slab(games, x, 1.11, -0.01, 0.276, 0.438, 0.099, "272630")
    slab(games, x, 0.935, 0.075, 0.25, 0.046, 0.05, "ce8449")
# Open sketchbook, ribbon, pencil, tea bowl.
slab(desk, 0.97, 0.831, 0.09, 1.12, 0.052, 0.76, "364441")
for x in [0.703, 1.237]:
    slab(desk, x, 0.876, 0.09, 0.529, 0.067, 0.719, "f2d8ac")
    for i in range(5):
        slab(desk, x, 0.85 + i * 0.01, 0.45, 0.504, 0.002, 0.003, "b48a65")
slab(desk, 1.36, 0.916, 0.414, 0.025, 0.003, 0.181, "bd3922")
rod(desk, (1.542, 0.821, -0.225), (1.548, 0.821, -0.201), 0.006, "212220", 6)
rod(desk, (1.548, 0.821, -0.201), (1.559, 0.821, -0.164), 0.012, "ffd393", 6)
rod(desk, (1.559, 0.821, -0.164), (1.7, 0.821, 0.337), 0.019, "ecae3b", 6)
rod(desk, (1.7, 0.821, 0.337), (1.71, 0.821, 0.375), 0.018, "34252a", 6)
lathe(
    desk,
    1.73,
    0.8,
    -0.32,
    [(0, 0.072), (0.03, 0.072), (0.066, 0.115), (0.21, 0.13), (0.215, 0.116), (0.185, 0.112)],
    "92b3a2",
    32,
)
lathe(desk, 1.73, 0.986, -0.32, [(0, 0.112), (0.002, 0.112)], "79351b", 32)


# Broken granite shore and moss caps.
def rock(x, z, r, h, moss=True):
    lathe(
        garden,
        x,
        -0.45,
        z,
        [(0, r), (h * 0.38, r * 1.08), (h * 0.8, r * 0.91), (h, r * 0.65)],
        pick(["637574", "465c61", "56665e", "858578"]),
        9,
        lean=rand(-0.36, 0.36),
        rough=0.25,
    )
    if moss:
        lathe(
            garden,
            x,
            -0.45 + h * 0.85,
            z,
            [(0, r * 0.84), (0.11 * h, r * 0.72), (0.24 * h, r * 0.46)],
            pick(["8d9d43", "517346", "66833a", "9dae52"]),
            11,
            rough=0.16,
        )
        for _ in range(13):
            a = rand(0, tau)
            leaf(
                foliage,
                (x + cos(a) * r * 0.58, h - 0.45, z + sin(a) * r * 0.58),
                (rand(-0.23, 0.23), rand(0.12, 0.46), rand(-0.18, 0.18)),
                rand(0.018, 0.063),
                pick(["96b42e", "4a8338", "bcd64b"]),
            )


for _ in range(140):
    x = rand(-12, 12)
    z = rand(-12, -8.6) if abs(x) < 5 else rand(-10, -0.9)
    rock(x, z, rand(0.35, 1.18), rand(0.36, 0.86))
for x, z in [(-3, -2), (-2.6, -2.6), (-3.5, -2.3), (2.55, -3.97), (2.9, -3.64), (3.5, -4.25)]:
    rock(x, z, rand(0.48, 0.82), rand(0.5, 0.88))
for i in range(8):
    rock(-2.05 + 0.54 * i, -1.89 - 0.69 * i, rand(0.36, 0.47), rand(0.19, 0.26), False)

# Stone garden lantern, warm paper inside the mullions.
x, z = 1.92, -3.74
rock(x, z, 0.73, 0.58)
lathe(
    garden,
    x,
    0.15,
    z,
    [(0, 0.4), (0.1, 0.41), (0.19, 0.23), (0.24, 0.17), (0.74, 0.14), (0.86, 0.32), (0.93, 0.34)],
    "73766b",
    8,
)
slab(garden, x, 1.11, z, 0.73, 0.12, 0.73, "98957e")
slab(light, x, 1.39, z, 0.43, 0.46, 0.43, "ffca6b")
for u in [-0.235, 0.235]:
    for v in [-0.235, 0.235]:
        slab(garden, x + u, 1.39, z + v, 0.067, 0.47, 0.067, "51534b")
for y in [1.23, 1.55]:
    slab(garden, x, y, z, 0.51, 0.025, 0.51, "543e31")
lathe(garden, x, 1.62, z, [(0, 0.36), (0.056, 0.63), (0.14, 0.46), (0.29, 0.25), (0.37, 0.115)], "505d58", 8)
lathe(garden, x, 1.73, z, [(0, 0.54), (0.09, 0.36), (0.27, 0.09)], "8b993d", 8, rough=0.07)
lathe(garden, x, 1.99, z, [(0, 0.13), (0.05, 0.15), (0.1, 0.081), (0.19, 0.132), (0.3, 0.04)], "68695e")

# Slit pads, radial veins and cupped lotus petals.
for cx, cz in [(-1.3, -3.8), (0.41, -2.35), (2.35, -2.18), (-3.6, -5.7), (1.4, -5.63), (3.72, -5.6)]:
    for i in range(19):
        x, z = cx + rand(-1, 1), cz + rand(-0.69, 0.69)
        y = -0.316 + rand(0.002, 0.037)
        r, angle = rand(0.09, 0.28), rand(0, tau)
        col = pick(["548449", "749943", "94ae56", "4a875e", "83a841"])
        for j in range(16):
            a, b = angle + j * 0.36, angle + (j + 1) * 0.36
            garden.face(
                [(x, y, z), (x + r * cos(a), y + 0.025, z + r * sin(a)), (x + r * cos(b), y + 0.025, z + r * sin(b))],
                col,
                rand(0.9, 1.1),
            )
        if i < 3:
            rod(garden, (x, y, z), (x, y + 0.15, z), 0.009, "678439")
            for j in range(15):
                a = j * 2.4
                s = 0.16 - j * 0.008
                leaf(
                    garden,
                    (x, y + 0.13, z),
                    (cos(a) * s, 0.09 + j * 0.009, sin(a) * s),
                    0.054,
                    pick(["ff9ca9", "f56886", "ffe6cf", "ffbfbd"]),
                )

# Layered bamboo groves. Leave the sunlit gap open to the distance.
greens = ["346346", "5d8936", "7f9c3e", "4a8346", "a4b549", "a8c444", "437650", "255c4c"]
for i in range(198):
    x, z = rand(-16, 16), rand(-21, -7)
    if i < 55:
        x, z = pick([-1, 1]) * rand(4.5, 9), rand(-8, -1.5)
    if -2 < x < 0.4 and z > -11:
        continue
    r, tilt, step = rand(0.051, 0.145), rand(-0.18, 0.18), rand(0.64, 1.28)
    stem = pick(["436c49", "708f41", "608457", "3c6249", "9ba244"])
    for j in range(6):
        h = j * step
        u = x + tilt * h
        lathe(garden, u, h, z, [(0, r), (0.046, r * 1.13), (0.104, r), (step, r * 0.93)], stem, 7, tilt)
        lathe(garden, u, h, z, [(0.04, r * 1.155), (0.067, r * 1.155)], "c5ca78", 7, tilt)
        if rand(0, 1) < 0.43:
            continue
        tip = Vector((rand(-1.26, 1.26), rand(0.23, 0.77), rand(-0.45, 0.45)))
        base = Vector((u, h, z))
        rod(foliage, base, base + tip, 0.014, "527342", 4)
        for _ in range(14):
            leaf(
                foliage,
                base + tip * rand(0.23, 1.15),
                (rand(-0.49, 0.49), rand(-0.52, 0.17), rand(-0.31, 0.31)),
                rand(0.023, 0.075),
                pick(greens),
            )

# Arching boughs over the water and sprays of foreground leaves.
for side in [-1, 1]:
    for _ in range(28):
        base = Vector((side * rand(3.5, 5), rand(2.2, 5.3), rand(-6, -2.2)))
        d = Vector((-side * rand(0.84, 3.85), rand(-1.2, 0.26), rand(-0.3, 0.3)))
        rod(foliage, base, base + d, 0.021, "354733", 5)
        for _ in range(38):
            leaf(
                foliage,
                base + d * rand(0.1, 1.15),
                (rand(-0.56, 0.56), rand(-0.55, 0.16), rand(-0.38, 0.38)),
                rand(0.026, 0.072),
                pick(greens),
            )
    for _ in range(95):
        leaf(
            foliage,
            (side * rand(2.2, 2.8), 0.02, rand(-1.5, -0.62)),
            (rand(-0.65, 0.65), rand(0.3, 1.48), rand(-0.4, 0.4)),
            rand(0.025, 0.109),
            pick(greens),
        )

for i in range(11):
    rock(rand(-1.9, 0.1), rand(-8.2, -7.25), rand(0.11, 0.32), rand(0.17, 0.38))
for batch in batches:
    batch.finish()
with tempfile.TemporaryDirectory() as directory:
    raw = Path(directory) / "garden.glb"
    bpy.ops.export_scene.gltf(
        filepath=str(raw),
        export_format="GLB",
        export_vertex_color="ACTIVE",
        export_active_vertex_color_when_no_material=True,
    )
    subprocess.run(
        [
            "npx",
            "--yes",
            "gltfpack@1.3.0",
            "-i",
            raw,
            "-o",
            out / "courtyard.glb",
            "-cc",
            "-ce",
            "ext",
            "-kn",
            "-kv",
            "-vpf",
            "-vp",
            "18",
        ],
        check=True,
    )
